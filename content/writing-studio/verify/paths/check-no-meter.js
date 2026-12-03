// Parameter set pasteMode=allow, showPasteMeter=false: the meter stays hidden.
module.exports = async function (page, h) {
  await h.click('#recorded-ok');
  await h.click('#step-draft');
  h.expect(!(await h.locator('#meter').isVisible()), 'the meter is hidden when showPasteMeter is false');
};
