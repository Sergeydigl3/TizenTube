import { VideoTranslationRequest, VideoTranslationResponse } from '@vot.js/shared/protos';
import { chromium } from 'playwright-core';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

// Local silent video, real VoT request for the public clip "Me at the zoo".
const dir = mkdtempSync(join(tmpdir(), 'vot-'));
const file = join(dir, 'video.webm');
let body;
try {
    execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i',
        'color=black:s=128x72:d=19', '-c:v', 'libvpx', file]);
    body = readFileSync(file);
} finally {
    rmSync(dir, { recursive: true });
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    const requests = [];
    page.on('request', request => {
        if (request.method() === 'POST' && request.url().endsWith('/video-translation/translate')) {
            requests.push(VideoTranslationRequest.decode(request.postDataBuffer()));
        }
    });
    page.on('pageerror', console.error);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://www.youtube.com/tv', route => route.fulfill({
        contentType: 'text/html', body: '<video></video>'
    }));
    await page.route('**/video.webm', route => route.fulfill({ body, contentType: 'video/webm' }));
    await page.goto('https://www.youtube.com/tv');
    await page.evaluate(() => {
        localStorage['ytaf-configuration'] = '{}';
        localStorage['yt.leanback.default::recurring_actions'] = JSON.stringify({
            data: { data: { whos_watching_fullscreen_zero_accounts: {} } }
        });
        window._yttv = {
            services: { mappings: {}, get() { return {}; } },
            commands: { instance: { resolveCommand() {} } },
            Actions: function Actions() {
                this.kind = 'TRANSPORT_CONTROLS_BUTTON_TYPE_FEATURED_ACTION';
                this.props = { data: { engagementActions: [] } };
                this.render = function () { return this.props.data.engagementActions; };
            }
        };
        window.video = document.querySelector('video');
        video.className = 'html5-video-player';
        window.id = 'jNQXAC9IVRw';
        video.getVideoData = () => ({ video_id: id });
        video.getVideoStats = () => ({});
        window.Audio = class extends Audio {
            constructor() { super(); window.track = this; }
        };
    });
    await page.addScriptTag({ path: '../dist/userScript.js' });
    await page.waitForFunction(() => _yttv.commands.instance.resolveCommand.toString().includes('setClientSettingEndpoint'));
    await page.evaluate(async () => {
        video.volume = .8;
        video.src = URL.createObjectURL(await (await fetch('/video.webm')).blob());
        await video.play();
        const actions = new _yttv.Actions();
        actions.render();
        const buttons = actions.render().filter(x => x.type.endsWith('_VOT'));
        if (buttons.length !== 1) throw Error('Expected one VoT button');
        window.openMenu = () => _yttv.commands.instance.resolveCommand(buttons[0].button.buttonRenderer.command);
        openMenu();
    });
    const press = key => page.keyboard.press(key);
    const dialog = page.locator('#tt-vot');
    await dialog.waitFor();
    await press('Enter');
    await page.waitForFunction(() => window.track && !track.paused);
    const row = name => dialog.locator('[data-row="' + name + '"]');
    assert.equal(requests[0].language, 'auto');
    assert.equal(requests[0].responseLanguage, 'ru');
    assert.equal(requests[0].useLivelyVoice, false);
    await row('lively').click();
    await page.waitForFunction(() => !track.paused && document.querySelector('#tt-vot [role=status]').textContent.includes('живая'));
    assert.equal(requests.at(-1).useLivelyVoice, true);
    await press('ArrowDown');
    await press('ArrowRight');
    await press('Escape');
    assert.equal(await dialog.count(), 0);
    assert.ok(await page.evaluate(() => Math.abs(video.volume - .24) < .001));
    await page.evaluate(() => { video.pause(); video.currentTime = 10; });
    await page.waitForFunction(() => !video.seeking && track.paused && Math.abs(track.currentTime - 10) < .4);
    await page.evaluate(() => video.playbackRate = 1.5);
    await page.waitForFunction(() => track.playbackRate === 1.5);
    await page.evaluate(() => video.play());
    await page.waitForFunction(() => !track.paused);
    await page.evaluate(() => window.id = 'other');
    await page.waitForFunction(() => track.paused && video.volume === .8);
    await page.evaluate(() => openMenu());
    await press('Enter');
    await press('Enter');
    assert.equal(await dialog.locator('button').first().innerText(), 'Перевести на русский');
    await row('target').click();
    await row('en').click();
    assert.equal(await row('lively').count(), 0);
    assert.equal(await row('start').innerText(), 'Перевести на английский');
    await row('target').click();
    await row('kk').click();
    assert.equal(await row('start').innerText(), 'Перевести на казахский');
    await row('target').click();
    await row('ru').click();
    assert.match(await row('lively').innerText(), /Живая/);
    await row('more').click();
    assert.match(await row('autoTranslate').innerText(), /Выкл/);
    await row('autoTranslate').click();
    await row('pause').click();
    await press('Escape');
    assert.equal(await row('more').evaluate(el => el === document.activeElement), true);
    await press('Escape');
    assert.ok(await page.evaluate(() => JSON.parse(localStorage['tt-vot']).autoTranslate));
    const count = requests.length;
    await page.evaluate(() => {
        video.currentTime = 0;
        window.id = 'jNQXAC9IVRw';
        history.replaceState(null, '', '#/watch?v=' + id);
    });
    await page.waitForFunction(() => video.paused);
    await page.waitForFunction(() => !video.paused && !track.paused);
    assert.equal(requests.length, count + 1);
    await page.evaluate(() => openMenu());
    await row('start').click();
    await page.waitForTimeout(1600);
    assert.equal(requests.length, count + 1, 'manual stop should suppress auto-restart');
    assert.equal(await page.evaluate(() => video.volume), .8);

    // Check an unsupported direction without sending another video to the provider.
    await page.route('**/video-translation/translate', route => route.fulfill({
        contentType: 'application/x-protobuf',
        body: Buffer.from(VideoTranslationResponse.encode(VideoTranslationResponse.fromPartial({
            status: 6
        })).finish())
    }));
    await row('target').click();
    await row('en').click();
    await row('start').click();
    await page.waitForFunction(() => document.querySelector('#tt-vot [role=status]').textContent.includes('исходная дорожка'));
    await page.waitForFunction(() => !video.paused);
    assert.equal(requests.at(-1).responseLanguage, 'en');
    assert.equal(requests.at(-1).useLivelyVoice, false);
    await row('target').click();
    await row('kk').click();
    await row('start').click();
    await page.waitForFunction(() => document.querySelector('#tt-vot [role=status]').textContent.includes('исходная дорожка'));
    assert.equal(requests.at(-1).responseLanguage, 'kk');
    assert.equal(requests.at(-1).useLivelyVoice, false);
    await row('more').click();
    await row('autoTranslate').click();
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowRight');
    assert.match(await row('offset').innerText(), /100 мс/);
    await press('Enter');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage['tt-vot']).offset), 0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage['tt-vot']).autoTranslate), false);
    assert.deepEqual(errors, []);
    console.log('VoT player checks passed');
} finally {
    await browser.close();
}
