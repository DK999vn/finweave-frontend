import {goldQuote} from './market-data.ts';
export {normalizePnj as normalizePnjGold} from './market-data.ts';
export const getPnjGold=(zone='00')=>goldQuote('PNJ','ring',zone);
