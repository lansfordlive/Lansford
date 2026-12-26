import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
let controller:Lenis|undefined;
export function mountSmoothScroll(){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const sync=()=>{controller?.destroy();controller=undefined;if(!reduced.matches)controller=new Lenis({autoRaf:true,lerp:.13,wheelMultiplier:1,syncTouch:false,anchors:{offset:-(document.querySelector<HTMLElement>('.header')?.offsetHeight||110)-12,duration:.9},allowNestedScroll:true,prevent:node=>node.matches('input,textarea,select,[contenteditable="true"],[data-lenis-prevent]')})};
 sync();reduced.addEventListener('change',sync);
 return()=>{reduced.removeEventListener('change',sync);controller?.destroy();controller=undefined};
}
export function scrollPage(target:number|HTMLElement,immediate=false,offset=0){
 if(controller){controller.resize();controller.scrollTo(target,{immediate,offset,duration:.9});return}
 const top=typeof target==='number'?target:window.scrollY+target.getBoundingClientRect().top;
 window.scrollTo({top:top+offset,behavior:immediate||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
