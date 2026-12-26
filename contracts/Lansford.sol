// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;
import {IERC20} from '@openzeppelin/contracts/token/ERC20/IERC20.sol';
import {IERC4626} from '@openzeppelin/contracts/interfaces/IERC4626.sol';
import {SafeERC20} from '@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol';
import {ReentrancyGuard} from '@openzeppelin/contracts/utils/ReentrancyGuard.sol';

/// @notice Owner-specific ERC-4626 position. Principal is a cost basis, never loss insurance.
/// Yield can only be harvested to the immutable treasury; it cannot be spent twice.
/// @dev Morpho Vault V2 returns zero from maxWithdraw/maxRedeem by design, so this contract never
/// uses those views. If the vault lacks liquidity, the vault call itself reverts.
contract LansfordAccount is ReentrancyGuard {
    using SafeERC20 for IERC20;

    address public immutable owner;
    IERC20 public immutable asset;
    IERC4626 public immutable vault;
    address public immutable treasury;
    uint256 public principal;

    event Deposited(address indexed owner, uint256 assets, uint256 shares);
    event Withdrawn(address indexed owner, uint256 assets, uint256 shares, uint256 costBasisRemoved);
    event SharesWithdrawn(address indexed owner, uint256 shares, uint256 costBasisRemoved);
    event YieldHarvested(address indexed owner, address indexed vault, address indexed treasury, uint256 assets);
    event Swept(address indexed owner, address indexed token, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, 'Owner only');
        _;
    }

    constructor(address o, address a, address v, address t) {
        require(o != address(0) && t != address(0), 'Zero address');
        owner = o;
        asset = IERC20(a);
        vault = IERC4626(v);
        treasury = t;
        require(vault.asset() == a, 'Wrong asset');
    }

    /// @return shares vault shares held here
    /// @return assets estimated value of those shares; not a promise of liquidity
    /// @return basis remaining cost basis
    /// @return yieldAssets positive value above the cost basis
    function position() public view returns (uint256 shares, uint256 assets, uint256 basis, uint256 yieldAssets) {
        shares = vault.balanceOf(address(this));
        assets = vault.convertToAssets(shares);
        basis = principal;
        yieldAssets = assets > basis ? assets - basis : 0;
    }

    function deposit(uint256 assets, uint256 minShares) external onlyOwner nonReentrant returns (uint256 shares) {
        require(assets > 0, 'Zero amount');
        uint256 beforeBalance = asset.balanceOf(address(this));
        asset.safeTransferFrom(owner, address(this), assets);
        require(asset.balanceOf(address(this)) - beforeBalance == assets, 'Transfer fee unsupported');
        asset.forceApprove(address(vault), assets);
        shares = vault.deposit(assets, address(this));
        require(shares > 0 && shares >= minShares, 'Share slippage');
        asset.forceApprove(address(vault), 0);
        principal += assets;
        emit Deposited(owner, assets, shares);
    }

    function redeem(uint256 shares, uint256 minAssets) external onlyOwner nonReentrant returns (uint256 assets) {
        uint256 removed = _removeBasis(shares);
        assets = vault.redeem(shares, owner, address(this));
        require(assets >= minAssets, 'Asset slippage');
        emit Withdrawn(owner, assets, shares, removed);
    }

    /// @notice Exit in kind: move vault shares to the owner wallet, for example when the vault has no free liquidity.
    function withdrawShares(uint256 shares) external onlyOwner nonReentrant {
        uint256 removed = _removeBasis(shares);
        IERC20(address(vault)).safeTransfer(owner, shares);
        emit SharesWithdrawn(owner, shares, removed);
    }

    /// @notice Send available yield to the service treasury. Principal cannot be harvested.
    function harvest(uint256 assets) external onlyOwner nonReentrant {
        require(assets > 0, 'Zero amount');
        (,,, uint256 profit) = position();
        require(assets <= profit, 'Only available yield');
        uint256 beforeBalance = asset.balanceOf(treasury);
        vault.withdraw(assets, treasury, address(this));
        require(asset.balanceOf(treasury) - beforeBalance == assets, 'Transfer fee unsupported');
        emit YieldHarvested(owner, address(vault), treasury, assets);
    }

    /// @notice Recover any other token sent here, such as reward distributions. Vault shares use withdrawShares.
    function sweep(address token, uint256 amount) external onlyOwner nonReentrant {
        require(token != address(vault), 'Use withdrawShares');
        require(amount > 0, 'Zero amount');
        IERC20(token).safeTransfer(owner, amount);
        emit Swept(owner, token, amount);
    }

    function _removeBasis(uint256 shares) private returns (uint256 removed) {
        uint256 total = vault.balanceOf(address(this));
        require(shares > 0 && shares <= total, 'Invalid shares');
        removed = shares == total ? principal : principal * shares / total;
        principal -= removed;
    }
}

contract LansfordFactory {
    address public immutable asset;
    address public immutable vault;
    address public immutable treasury;
    mapping(address => address) public accounts;

    event AccountCreated(address indexed owner, address indexed account);

    constructor(address a, address v, address t) {
        require(a != address(0) && v != address(0) && t != address(0), 'Zero address');
        require(IERC4626(v).asset() == a, 'Wrong asset');
        asset = a;
        vault = v;
        treasury = t;
    }

    function createAccount() external returns (address account) {
        require(accounts[msg.sender] == address(0), 'Account exists');
        account = address(new LansfordAccount(msg.sender, asset, vault, treasury));
        accounts[msg.sender] = account;
        emit AccountCreated(msg.sender, account);
    }
}

contract LansfordPayments is ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable asset;
    address public immutable treasury;
    mapping(bytes32 => bool) public paid;

    event CreditsFunded(bytes32 indexed paymentId, address indexed payer, address indexed beneficiary, uint256 assets);

    constructor(address a, address t) {
        require(a != address(0) && t != address(0), 'Zero address');
        asset = IERC20(a);
        treasury = t;
    }

    function fund(bytes32 paymentId, address beneficiary, uint256 assets) external nonReentrant {
        require(!paid[paymentId] && paymentId != 0 && beneficiary != address(0) && assets > 0, 'Invalid payment');
        paid[paymentId] = true;
        uint256 beforeBalance = asset.balanceOf(treasury);
        asset.safeTransferFrom(msg.sender, treasury, assets);
        require(asset.balanceOf(treasury) - beforeBalance == assets, 'Transfer fee unsupported');
        emit CreditsFunded(paymentId, msg.sender, beneficiary, assets);
    }
}
