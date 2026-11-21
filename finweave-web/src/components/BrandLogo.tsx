import './brand-logo.css';
import icon from './assets/finweave-icon.webp';
import wordmarkImage from './assets/finweave-wordmark.webp';

/** Display the supplied artwork, framing out its original outer whitespace. */
export function BrandLogo({wordmark=false,decorative=false}:{wordmark?:boolean;decorative?:boolean}) {
 return <span className={`brand-logo ${wordmark?'brand-logo-wordmark':'brand-logo-icon'}`}><img src={wordmark ? wordmarkImage : icon} alt={decorative?'':'FinWeave'} draggable={false}/></span>;
}
