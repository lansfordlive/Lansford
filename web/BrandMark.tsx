import {useId} from 'react';
// Render the original white emblem without its opaque square. No replacement design.
export default function BrandMark(){
 const id='mark-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 return <svg className="card-brand-logo card-brand-symbol" viewBox="220 220 810 810" role="img" aria-label="Lansford logo"><defs><clipPath id={`${id}-crop`}><rect x="270" y="270" width="710" height="715"/></clipPath><filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.5 2.5 2.5 0 -3.7"/></filter></defs><g clipPath={`url(#${id}-crop)`}><image href="/assets/logo.png" width="1254" height="1254" filter={`url(#${id})`}/></g></svg>;
}
