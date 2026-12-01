import './piggy-bank.css';

/** Heo đất và đồng xu vàng, thuần trang trí. */
export function PiggyBankArt({size=120}:{size?:number}){
 return <svg className="piggy-art" width={size} height={size} viewBox="0 0 160 160" aria-hidden="true" focusable="false">
  <ellipse className="piggy-shadow" cx="82" cy="141" rx="56" ry="7"/>
  <g className="piggy-coin"><circle cx="84" cy="28" r="17" fill="#e5b24c"/><circle cx="84" cy="28" r="12" fill="#f7d88b"/><rect x="80" y="24" width="8" height="8" rx="1.5" fill="#c28a22"/></g>
  <g fill="#d9736f"><rect x="46" y="112" width="17" height="28" rx="8"/><rect x="104" y="112" width="17" height="28" rx="8"/></g>
  <path d="M138 84c14-3 13-20 3-17-7 3-2 13 7 9" fill="none" stroke="#e88d88" strokeWidth="5" strokeLinecap="round"/>
  <ellipse cx="84" cy="90" rx="58" ry="43" fill="#f2a7a2"/>
  <path d="M43 62 40 34c13 1 23 9 27 19Z" fill="#e88d88"/><path d="M96 51c5-11 15-18 27-18l-5 30Z" fill="#e88d88"/>
  <rect x="68" y="53" width="32" height="6" rx="3" fill="#3b231d"/>
  <ellipse cx="62" cy="101" rx="22" ry="16" fill="#e88d88"/><g fill="#3b231d"><circle cx="55" cy="101" r="4"/><circle cx="69" cy="101" r="4"/><circle cx="48" cy="79" r="4.5"/><circle cx="86" cy="79" r="4.5"/></g>
  <circle cx="101" cy="94" r="8" fill="#e88d88" opacity=".6"/>
 </svg>;
}
