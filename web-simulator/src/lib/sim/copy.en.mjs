// English copy of the simulator, embed, card and demo. Plain words, no dashes as punctuation.
export const meta = {
  toolName: 'WLED Effect Simulator',
  title: 'Free WLED Simulator: Preview Effects and Presets Online',
  description: 'Free WLED simulator. Pick an effect, palette and colors, play it on an LED strip or matrix, open your presets.json and share the look as a link. No account.',
  h1: 'WLED Effect Simulator by MeowScript',
  lead: 'Try WLED effects on a strip or a matrix before you change your lights. Free, no account, and your files stay on your device.',
  notAffiliated: 'Independent tool by MeowScript LLC. Not affiliated with or endorsed by the WLED project.',
  source: 'Source code and license',
  crumb: 'WLED Effect Simulator', home: 'Home',
  schemaFeatures: ['Plays WLED effects in the browser', 'LED strip and 2D matrix', 'Opens presets.json files on the device', 'Share links', 'WLED JSON and web link export'],
  cardTitle: 'Printable QR Card for WLED Controller Boxes',
  cardDescription: 'Make a small printable card for your WLED controller box, with a QR code that opens the light and one that opens its look. Nothing is stored or uploaded.',
  embedTitle: 'LED look',
  ogAlt: 'WLED Effect Simulator by MeowScript, with an LED matrix and an LED strip playing WLED effects',
};
export const ui = {
  canvas: 'LED preview', loading: 'Loading effects', failed: 'The effects could not be loaded. Check your connection and reload the page.',
  noscript: 'The live preview needs JavaScript. The list of effects and the answers below work without it.',
  play: 'Play', pause: 'Pause', surprise: 'Surprise me', restart: 'Start again',
  viewGroup: 'How the strip is drawn', viewLed: 'LED view', viewLine: 'COB view', dotsNote: '{leds} LEDs, shown as {dots} dots',
  shape: 'Light', strip: 'Strip', matrix: 'Matrix', leds: 'LEDs', width: 'Width', height: 'Height',
  segment: 'Segment', effect: 'Effect', find: 'Find an effect', groupBoth: 'Strip and matrix', groupMatrix: 'Matrix only', groupSound: 'Reacts to sound',
  noMatch: 'No effect has that name', palette: 'Palette', colors: 'Colors', color1: 'Color 1', color2: 'Color 2', color3: 'Color 3', colNone: 'This effect and palette don\'t use your colors. Palettes that start with * do.', colSome: 'Faded colors aren\'t used by this effect and palette.',
  speed: 'Speed', intensity: 'Intensity', brightness: 'Brightness', custom1: 'Custom 1', custom2: 'Custom 2', custom3: 'Custom 3', option1: 'Option 1', option2: 'Option 2', option3: 'Option 3',
  more: 'More settings',
  soundNote: 'This effect reacts to music on a real light. Here it moves to a made-up beat.',
  matrixNote: 'This effect needs a matrix, so the preview switched to one.',
  effectNote: 'Not every effect is here. Effects that are not shown play as Solid.',
  flashTitle: 'Flashing light', flashText: 'Some effects flash quickly and can trigger seizures in people with photosensitive epilepsy, even in people who have never had one. Press Play to start the preview.', flashTextShort: 'Some effects flash quickly and can trigger seizures in people with photosensitive epilepsy.', flashPlay: 'Play', flashStill: 'Keep still', sendWhole: 'The web link only sets a simple look: one segment over the whole light, using an effect that all WLED versions since 0.15 support. To send this look, use Copy WLED JSON.', overlapNote: 'Some segments of this look share LEDs, and a real light shows that differently than this preview does. Move the segments apart to send or copy the look.', copyBlocked: 'The browser did not allow copying. Allow it for this page and try again.', untestedNote: 'This look could not be checked for flashing here. Assume it can flash.', flashChoiceOn: 'Flashing previews: on', flashChoiceOff: 'Flashing previews: off', flashChoiceChange: 'change', flashSend: 'This effect flashes. Make sure nobody who can see the light is sensitive to flashing.', paletteOff: 'not available here', paletteNote: 'The simulator cannot show this palette. Your light has it, and the link and the JSON still include it.',
  share: 'Share', copyLink: 'Copy link', openApp: 'Open in WLED Max', openAppNote: 'Opens this look in WLED Max on this device, so you can try it on your light and save it as a preset.', openAppGet: 'Get WLED Max', openAppMissing: 'WLED Max did not open. Is it installed and up to date?', copyJson: 'Copy WLED JSON', copied: 'Copied', copyFail: 'Copy did not work. Select the text below and copy it.',
  presetsTitle: 'Play your presets.json', presetsText: 'In WLED, open Config, then Security & Updates, and choose Backup presets. Then open that file here. It is read on this device and never uploaded.',
  presetsButton: 'Open presets.json', presetsDrop: 'or drop the file on the page',
  presetsCount: '{n} presets found. Pick one to play it.', presetsErr: { timeout: 'Reading that file took too long. Try again, or open a smaller file.', size: 'That file is too big to be a presets file.', json: 'That file is not valid JSON. Use the backup file from WLED.', shape: 'That does not look like a WLED presets file.', none: 'No presets found in that file.' },
  presetPlaylist: 'playlist', presetCommand: 'command', presetOff: 'turns the light off', presetOnly: 'Nothing to preview here.',
  presetNotes: { effect: 'Uses an effect that is not shown here. It plays as Solid.', palette: 'Uses a palette that is not part of the simulator. Your light shows it.', segments: 'Has more than 8 segments. The first 8 are shown.', size: 'Bigger than the preview. Only part of it is shown.', pixels: 'Has colors set for single pixels, which are not shown.', frozen: 'Has a frozen segment, which moves in this preview.' },
  sendTitle: 'Put it on your light', sendText: 'Type the address of your light. The link opens your light in a new tab and sets this look on it. It works when you are on the same network as the light, and it does not change your saved presets.',
  sendLabel: 'Address of your light', sendPh: '192.168.1.50 or wled-porch.local', sendOpen: 'Set this look', sendCopy: 'Copy the web link', sendBad: 'Use an address on your own network, such as 192.168.1.50 or wled-porch.local.',
  
  sendWhy: 'Why a new tab: browsers do not let a secure website quietly talk to a light at home, and that is a good thing. A link that you open yourself always works.',
  qrTitle: 'Open this look on your phone', qrShow: 'Show QR code', qrAlt: 'QR code of this look',
  embedTitle: 'Put this look on your website', embedText: 'Paste this code into your page. The player loads when a visitor scrolls to it. The credit line is up to you.', embedCredit: 'Add a credit line', embedCreditText: 'Look made at', embedCopy: 'Copy code', cardLink: 'Make a printable card', noJs: '',
};
export const body = {
  how: { title: 'How to use it', items: ['Pick an effect. The sliders show the names WLED uses for that effect.', 'Pick a palette, or pick Default to use your three colors.', 'Choose a strip or a matrix and set its size.', 'Copy the link to share it. Whoever opens it sees the same look moving.'] },
  diff: { title: 'What can look different on real LEDs', items: [
    'The effects and their numbers follow WLED 16.0.1. On older versions a few numbers mean another effect or none.',
    'LEDs are brighter than a screen, and their colors differ. White channels are shown as plain white.',
    'Effects that use chance, such as Twinkle or Fire, never run the same way twice on a light.',
    'Sound effects move to a made-up beat, because the page does not listen to your microphone.',
    'Ten palettes are not included: Red & Blue, Yellowout, Departure, Sherbet, Hult, Hult 64, Jul, Rewhi, Fire and Icefire. Custom palettes from your light, Image, Copy Segment, Scrolling Text and Slow Transition are not included either.' ] },
  list: { title: 'All effects in the simulator', text: '{n} effects. The number is the effect ID that WLED uses.', matrix: 'matrix', sound: 'sound' },
  faqTitle: 'Questions',
  faqs: [
    { q: 'Is my presets.json uploaded?', a: 'No. The file is opened by your browser on your device. Nothing in it is sent anywhere.' },
    { q: 'What is in a share link?', a: 'The effect, palette, colors, sliders and size. No name or other text. It all sits after the # in the link. Browsers do not send that part to a server, so we never see it and nothing is stored.' },
    { q: 'Will my light look exactly like this?', a: 'Close, but not exactly. Your WLED version, LED count, brightness and the type of LED all change it. Try the look on your light before you save it as a preset.' },
    { q: 'Can I use it without the WLED Max app?', a: 'Yes. The simulator works for anyone with a WLED light. Copy the JSON or use the web link.' },
    { q: 'Is this made by the WLED team?', a: 'No. MeowScript LLC makes it independently. It is not affiliated with or endorsed by the official WLED project.' },
  ],
  credit: { title: 'Source code and license', text: 'Based on WLED by Christian Schwinne and contributors. Modified by MeowScript LLC. Licensed under the EUPL 1.2.', link: 'Source code and license', notice: 'License, credits and files', terms: 'Terms of use for the web tools', safety: 'Safety notice' },
  links: { title: 'Related', items: [ ['/guides/wled-effect-simulator/', 'How to use the simulator'], ['/guides/wled-effects-list-live-preview/', 'WLED effects list'], ['/guides/wled-presets-boot-preset/', 'Presets and the boot preset'], ['/guides/wled-2d-matrix-setup/', 'Set up a 2D matrix'], ['/apps/wled-max/', 'WLED Max for iOS and Android'] ] },
};
export const card = {
  h1: 'QR card for a controller box',
  lead: 'Fill in the form, print the card on paper or a label, and stick it on the box. The first code opens the light. The second one opens its look.',
  light: 'Name of the light', lightPh: 'Porch', room: 'Where it is', roomPh: 'Front of the house', addr: 'Address on the network', addrPh: '192.168.1.50',
  look: 'Link to a look (optional)', lookPh: 'Paste a share link from the simulator', contact: 'Installer or contact (optional)', contactPh: 'Name and phone',
  size: 'Size', sizes: { small: 'Label, 62 x 40 mm', card: 'Card, 85 x 54 mm', big: 'Box sign, 148 x 105 mm' },
  print: 'Print', note: 'What you type stays on this page. It is not stored or sent. If the address of the light changes, print a new card, or reserve the address in your router.',
  qrLight: 'Open the light', qrLook: 'See the look', badAddr: 'Use an address on your own network, such as 192.168.1.50.', badLook: 'Paste a full share link from the simulator.', back: 'Back to the simulator', preview: 'Preview',
  foot: 'meowscript.com', disclaimer: 'Not affiliated with the WLED project.',
};
export const demo = { title: 'Try it right here', text: 'Pick a look and a color. The app shows the same kind of live preview before anything changes on your lights.', start: 'Play with the lights', full: 'Open the full simulator', frame: 'Playable light demo', looks: 'Look', color: 'Color' };
export const embed = { openSim: 'Open in the simulator', flashTitle: 'Flashing light', flashText: 'Some effects flash quickly and can trigger seizures in people with photosensitive epilepsy, even in people who have never had one. Press Play to start the preview.', flashTextShort: 'Some effects flash quickly and can trigger seizures in people with photosensitive epilepsy.', flashPlay: 'Play', flashStill: 'Keep still', flashChoiceOn: 'Flashing previews: on', flashChoiceOff: 'Flashing previews: off', flashChoiceChange: 'change', looks: 'Look', color: 'Color', open: 'Open this look', source: 'Source and license', license: 'License and credits', notAffiliated: 'Independent tool by MeowScript LLC. Not affiliated with or endorsed by the WLED project.', pause: 'Pause', play: 'Play', failed: 'The preview could not be loaded.' };

export const licence = {
  title: 'License and Source Code of the WLED Effect Simulator', h1: 'License and source code', description: 'License, source code, credits and file checksums of the WLED Effect Simulator by MeowScript.',
  p: ['This simulator contains code from WLED (https://github.com/wled/WLED), version 16.0.1.', 'Copyright (c) 2016-present Christian Schwinne and individual WLED contributors. Licensed under the EUPL v. 1.2 or later. Modifications Copyright (c) 2026 MeowScript LLC, last modified on December 11, 2026.', 'The simulator is licensed to you under the European Union Public Licence, version 1.2 (EUPL 1.2), by the copyright holders named above. You accept the license by using the rights it grants, for example by copying, changing or sharing the code.'],
  source: 'Source code for the version running here', tag: 'tag', files: 'Files served', text: 'License text', notice: 'Notices and credits', gpl2: 'GNU General Public License 2 (full text, for the palettes)', fdl12: 'GNU Free Documentation License 1.2 (full text, for the palettes by Nevit Dilmen)', palettes: 'Where each palette comes from',
  credits: { title: 'Other software, data and fonts', intro: 'These parts are used under their own licenses. Their full license texts are in the notices file, and the full texts of the palette licenses are linked below.', items: ['FastLED 3.6.0, parts of the color, palette and math code: MIT License, Copyright (c) 2013 FastLED.', 'qrcode 1.5.4, used by the QR card: MIT License, Copyright (c) 2012 Ryan Day.', 'dijkstrajs 1.0.3, part of qrcode: MIT License, Copyright (C) 2008 Wyatt Baldwin.', 'Unicode Character Database 15.1.0, Scripts.txt: Unicode License v3, Copyright (c) 1991-2023 Unicode, Inc.', 'Inter font: SIL Open Font License 1.1, Copyright (c) 2016 The Inter Project Authors.', 'Color palettes from cpt-city, adjusted by the WLED contributors: the author, source and license of each palette are in the palette list. Among them, 12 palettes by Nevit Dilmen are published on cpt-city under the GNU GPL (no version given; the record\'s license text is the GNU Free Documentation License 1.2), and Drywet from the Generic Mapping Tools (Wessel and Smith) under the GNU GPL 2.'], linksTitle: 'License texts for the palettes', links: [['GNU General Public License 2 (full text on this site)', '/wled/licenses/GPL-2.0.txt'], ['GNU Free Documentation License 1.2 (full text on this site)', '/wled/licenses/FDL-1.2.txt'], ['Creative Commons Attribution 3.0', 'https://creativecommons.org/licenses/by/3.0/']] },
  end: ['You can read and save the source, the license and the notices at no cost and without an account. We keep the source available for as long as we offer this version.', 'As the EUPL states, the code is provided as is, without warranties, and liability is limited as set out in sections 7 and 8 of the license. Rights you have under mandatory law are not affected.', 'The MeowScript name and logo, the rest of this website and the WLED Max app are separate and are not covered by this license, except for the app parts listed in our terms.'],
};
