import * as playback from '../features/votPlayback.js';
import { labels, languages, settings, save } from '../features/votSettings.js';
import styles from './vot.css';

const held = new Set();
window.addEventListener('keyup', event => {
    if (held.delete(event.keyCode)) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
}, true);

const main = ['start', 'language', 'target', 'lively', 'background', 'voice', 'more', 'close'];
const advanced = ['autoTranslate', 'pause', 'notify', 'offset', 'back'];
const titles = {
    language: 'Язык видео', target: 'Язык перевода', lively: 'Тип озвучки',
    background: 'Оригинал', voice: 'Громкость озвучки', more: 'Дополнительные настройки',
    close: 'Закрыть', back: 'Назад', autoTranslate: 'Автоперевод',
    pause: 'Пауза до готовности', notify: 'Уведомления', offset: 'Задержка голоса'
};
const privacy = 'Ссылка на видео передаётся Яндексу через vot-worker.vtrans.eu.cc при запуске перевода.';
const hints = {
    autoTranslate: 'При включении ссылки на просматриваемые видео автоматически передаются Яндексу через vot-worker.vtrans.eu.cc.',
    pause: 'Возобновить просмотр, когда перевод готов. Если вы сами поставили видео на паузу, оно останется на паузе.',
    notify: 'Показывать состояние перевода поверх видео, когда меню закрыто.',
    offset: 'Влево — голос раньше, вправо — позже. Шаг 100 мс. Нажмите ОК для сброса.',
    language: 'Нажмите ОК для выбора из списка. «Авто» доверяет определение языка сервису.',
    target: 'Нажмите ОК для выбора языка. Доступность перевода зависит от ролика и пары языков.',
    lively: 'Живая озвучка доступна для русского языка. Если сервис её не поддерживает, включится обычная.',
    more: 'Автоперевод, пауза до готовности, уведомления и синхронизация голоса.'
};

function value(name) {
    if (languages[name]) return labels[settings[name]];
    if (name === 'lively') return settings.lively ? 'Живая' : 'Обычная';
    if (name === 'offset') return (settings.offset > 0 ? '+' : '') + settings.offset + ' мс';
    if (name === 'voice' || name === 'background') return settings[name] + '%';
    if (name === 'more') return '›';
    if (typeof settings[name] === 'boolean') return settings[name] ? 'Вкл' : 'Выкл';
    return '';
}

export function openVot() {
    if (document.getElementById('tt-vot')) return;
    playback.prepareMenu();
    const previous = document.activeElement;
    const overlay = document.createElement('div');
    overlay.id = 'tt-vot';
    overlay.innerHTML = `<style>${styles}</style>
        <section role="dialog" aria-modal="true" aria-labelledby="tt-vot-title">
            <small></small>
            <h2 id="tt-vot-title"></h2>
            <div role="status"></div>
            <div class="vot-rows"></div>
            <footer></footer>
        </section>`;
    document.body.appendChild(overlay);
    const list = overlay.querySelector('.vot-rows');
    let screen = 'main';
    let index = 0;
    let rows;

    function refresh() {
        const picker = languages[screen];
        const target = labels[settings.target].toLowerCase();
        overlay.querySelector('small').textContent = 'VoT   /   ' + (settings.autoTranslate ? 'АВТОПЕРЕВОД ВКЛЮЧЁН' : 'ПЕРЕВОД ВИДЕО');
        overlay.querySelector('h2').textContent = screen === 'main' ? 'Голосовой перевод' : titles[screen];
        overlay.querySelector('[role=status]').textContent = playback.message() ||
            (picker ? 'Выберите язык и нажмите ОК' : labels[settings.language] + ' → ' + labels[settings.target]);
        const selected = rows[index];
        overlay.querySelector('footer').textContent = picker ? 'ОК — выбрать · Назад — отменить' : hints[selected] || privacy;
        rows.forEach((name, i) => {
            const button = list.children[i];
            const title = name === 'start'
                ? playback.active() ? 'Остановить перевод' : 'Перевести на ' + target
                : picker ? labels[name] : titles[name];
            button.firstChild.textContent = title;
            const detail = picker ? (name === settings[screen] ? '✓' : '') : value(name);
            button.lastChild.textContent = detail && !picker && name !== 'more' ? '‹  ' + detail + '  ›' : detail;
        });
        list.children[index].focus();
    }

    function show(next, focus) {
        screen = next;
        rows = languages[next] || (next === 'more' ? advanced :
            main.filter(name => name !== 'lively' || settings.target === 'ru'));
        index = Math.max(0, rows.indexOf(focus));
        list.textContent = '';
        rows.forEach((name, i) => {
            const button = document.createElement('button');
            button.dataset.row = name;
            button.appendChild(document.createElement('span'));
            button.appendChild(document.createElement('b'));
            button.onclick = event => {
                index = i;
                const rect = button.lastChild.getBoundingClientRect();
                const arrow = event.target === button.lastChild && rect.width > 0;
                const step = arrow && event.clientX < rect.left + rect.width / 2 ? -1 : 1;
                activate(step, !arrow || !(name in settings));
            };
            list.appendChild(button);
        });
        refresh();
    }
    function close() {
        window.removeEventListener('keydown', key, true);
        playback.onChange(null);
        overlay.remove();
        previous?.focus?.();
    }
    function back() {
        if (screen === 'main') return close();
        show('main', screen);
    }
    function changeTranslation(name, next) {
        if (settings[name] !== next) {
            const restart = playback.active();
            playback.resetStatus();
            settings[name] = next;
            save();
            if (restart) playback.start();
        }
        show('main', name);
    }
    function activate(step, confirm = false) {
        const name = rows[index];
        if (languages[screen]) {
            if (confirm) changeTranslation(screen, name);
            return;
        }
        if (languages[name]) {
            if (confirm || playback.active()) return show(name, settings[name]);
            const choices = languages[name];
            return changeTranslation(name, choices[(choices.indexOf(settings[name]) + step + choices.length) % choices.length]);
        }
        if (name === 'lively') return changeTranslation(name, !settings.lively);
        if (name === 'more') return show('more');
        if (name === 'close' || name === 'back') return back();
        if (name === 'start') {
            if (playback.active()) playback.stop();
            else playback.start();
            return;
        }
        if (typeof settings[name] === 'boolean') {
            settings[name] = !settings[name];
            if (name === 'autoTranslate') playback.configureAuto();
        } else if (name === 'offset') {
            settings.offset = confirm ? 0 : Math.max(-3000, Math.min(3000, settings.offset + step * 100));
            playback.mix(true);
        } else {
            settings[name] = Math.min(100, Math.max(0, settings[name] + step * 10));
            playback.mix();
        }
        save();
        refresh();
    }
    function key(event) {
        const code = event.keyCode;
        if (![9, 13, 27, 32, 37, 38, 39, 40, 461, 10009].includes(code)) return;
        held.add(code);
        event.preventDefault();
        event.stopImmediatePropagation();
        if ([27, 461, 10009].includes(code)) return back();
        if (code === 13 || code === 32) {
            if (!event.repeat) activate(1, true);
        } else if (code === 37 || code === 39) {
            const name = rows[index];
            if (name in settings && (!event.repeat || typeof settings[name] === 'number')) activate(code === 37 ? -1 : 1);
            else if (code === 39 && name === 'more') show('more');
        } else {
            index = (index + (code === 38 || event.shiftKey ? -1 : 1) + rows.length) % rows.length;
            refresh();
        }
    }
    overlay.onclick = event => { if (event.target === overlay) close(); };
    window.addEventListener('keydown', key, true);
    playback.onChange(refresh);
    show('main');
}
