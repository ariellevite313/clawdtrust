// Texte depuis une image : corps brut (image), réponse { text, words, lines }.
import { rawHandler } from '../lib/handler.js';
import { imageToText } from '../lib/ocr.js';
export const config = { api: { bodyParser: false } };
export default rawHandler(buf => imageToText(buf), { maxBytes: 15e6, kind: 'ocr', history: false });
