// Every test must pass the start-up password screen first. WXP_TEST_PASSWORD is the password (never stored in the repo).
module.exports = async function unlock(page) {
  const pw = process.env.WXP_TEST_PASSWORD;
  if (!pw) throw new Error('Set WXP_TEST_PASSWORD to the wXp start-up password to run the e2e scripts.');
  const box = page.locator('input[type=password]');
  if (await box.count() === 0) await box.first().waitFor({ timeout: 5000 }).catch(() => {});
  if (await box.count()) { await box.first().fill(pw); await page.keyboard.press('Enter'); await box.first().waitFor({ state: 'detached', timeout: 15000 }); }
};
