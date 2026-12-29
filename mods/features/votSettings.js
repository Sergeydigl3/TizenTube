import { availableLangs, availableTTS } from '@vot.js/shared/consts';

export const labels = {
    auto: 'Авто', en: 'Английский', ru: 'Русский', kk: 'Казахский', de: 'Немецкий',
    fr: 'Французский', es: 'Испанский', it: 'Итальянский', zh: 'Китайский',
    ko: 'Корейский', ar: 'Арабский', ja: 'Японский'
};
export const languages = { language: availableLangs, target: availableTTS };
export const settings = {
    language: 'auto', target: 'ru', background: 20, voice: 100,
    lively: false, autoTranslate: false, pause: false, notify: true, offset: 0
};
const key = 'tt-vot';
try {
    const saved = JSON.parse(localStorage.getItem(key)) || {};
    for (const name of Object.keys(settings)) {
        const value = saved[name];
        if (languages[name]?.includes(value)) settings[name] = value;
        if (typeof settings[name] === 'boolean' && typeof value === 'boolean') settings[name] = value;
        if (typeof settings[name] === 'number' && Number.isInteger(value)) {
            const valid = name === 'offset' ? Math.abs(value) <= 3000 : value >= 0 && value <= 100;
            if (valid) settings[name] = value;
        }
    }
} catch { /* Storage is optional on TV browsers. */ }

export function save() {
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch {}
}
