// Reorder and nest the outline with every kind of input: drag (mouse), Alt+Up,
// Tab / Shift+Tab, the indent and outdent buttons, Enter to add, Backspace to
// remove an empty item. Checks the exact order and nesting (3 levels).
const L = require('./lib');
module.exports = async function (page, h) {
  await L.begin(h);
  await L.stage(h, 'brainstorm');
  await L.addNotes(h, ['Sleep', 'Body clocks', 'Hours needed', 'Attendance', 'Start later', 'Buses']);
  await L.stage(h, 'outline');
  const id = (n) => 'o' + n;
  await L.dragTo(h, page, `#row-${id(5)} .handle`, `#row-${id(1)}`, 'before');
  await L.center(h, '#f-o3'); await h.click('#f-' + id(3)); await h.press('Alt+ArrowUp');
  let ord = await h.eval(() => Array.prototype.map.call(document.querySelectorAll('#outline .orow'), r => r.getAttribute('data-id')));
  h.expect(ord.join() === 'o5,o1,o3,o2,o4,o6', 'drag and Alt+Up reorder the outline', ord.join());
  await L.center(h, '#f-o1'); await h.click('#f-o1'); await h.press('Tab');
  await L.center(h, '#f-o3'); await h.click('#f-o3'); await h.press('Tab'); await h.press('Tab');
  await L.center(h, '#row-o2'); await h.click('#row-o2 [data-act="in"]');
  await L.center(h, '#row-o4'); await h.click('#row-o4 [data-act="in"]'); await L.center(h, '#f-o4'); await h.click('#f-o4'); await h.press('Shift+Tab');
  await L.center(h, '#row-o6'); await h.click('#row-o6 [data-act="in"]');
  await L.center(h, '#f-o6'); await h.click('#f-o6'); await h.press('End'); await h.press('Enter'); await h.type('Sports practice', { delay: 10 });
  await h.press('Enter'); await h.press('Backspace');
  const r = await L.rows(h);
  h.expect(r.join(' | ') === '1:Start later | 2:Sleep | 3:Hours needed | 2:Body clocks | 1:Attendance | 2:Buses | 2:Sports practice', 'exact nesting after keys and buttons', r.join(' | '));
  h.expect((await h.text('#row-o3 .olabel')) === 'i.' && (await h.text('#row-o4 .olabel')) === '2.', 'numbering follows the levels');
  await L.field(h, 'th'); await h.type('Schools should start later.', { delay: 10 });
  await h.checkpoint('moved');
  await L.stage(h, 'draft'); await L.field(h, 'dr'); await h.type('A short start.', { delay: 10 });
  await L.submit(h);
};
