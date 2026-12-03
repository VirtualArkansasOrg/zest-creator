// Parameter set pasteMode=block: no meter, and the prompt says pasting is off.
module.exports = async function (page, h) {
  h.expect(!(await h.locator('#meter').isVisible()), 'no paste meter in block mode');
  h.expect(/Pasting from outside is turned off/.test(await h.text('#recorded')), 'the What\'s recorded panel says pasting is off');
};
