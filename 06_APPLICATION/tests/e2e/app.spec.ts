import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PW = "correct horse battery";
async function signUp(page: Page, name = "Pat Treasurer") {
  const email = `t${Date.now()}${Math.random().toString(36).slice(2)}@example.com`;
  if (!page.url().includes("/signup")) await page.goto("/signup");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PW);
  await page.getByLabel("I am 18 or older").check();
  await page.getByRole("button", { name: "Create account" }).click();
  const code = await page.getByTestId("recovery").innerText();
  await page.getByRole("link", { name: "I saved it, continue" }).click();
  return { email, code };
}
const nav = (page: Page, name: string) => page.getByRole("navigation", { name: "Team" }).getByRole("link", { name, exact: true }).click();
async function sound(page: Page, where: string) {
  await expect(page).toHaveTitle(/Dueline/);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, `${where}: sideways scroll`).toBeLessThanOrEqual(0);
  const r = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(r.violations.map((v) => `${where}: ${v.id} ${v.nodes[0]?.html.slice(0, 160)}`)).toEqual([]);
}
const watch = (page: Page) => {
  const bad: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) bad.push(m.text());
  });
  page.on("pageerror", (e) => bad.push(e.message));
  return bad;
};

test("a treasurer runs a season from sign-up to a reconciled month", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const bad = watch(page);
  await signUp(page);
  await page.getByRole("link", { name: "Start a team" }).click();
  await page.getByLabel("Team name").fill("Riverside U11 Otters");
  await page.getByLabel("Season", { exact: true }).fill("2026–27");
  const past = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  await page.getByLabel("Records start on").fill(past(70));
  await page.getByLabel("e-Transfer address").fill("otters@example.com");
  await page.getByRole("button", { name: "Create team" }).click();

  await page.getByLabel("Families", { exact: true }).fill("Abara, abara@example.com\nBouchard\nChen\nGill\nNair");
  await page.getByRole("button", { name: "Add families" }).click();
  await expect(page.getByText("Added 5 families.")).toBeVisible();

  await nav(page, "Budget");
  await page.locator("#expense-cat").selectOption("Tournaments");
  await page.locator("#expense-amount").fill("abc");
  await page.getByRole("button", { name: "Add line" }).first().click();
  await expect(page.getByRole("alert").filter({ hasText: "dollars" })).toBeVisible();
  await expect(page.locator("#expense-amount")).toHaveValue("abc"); // what was typed is kept
  await page.locator("#expense-amount").fill("1,000");
  await page.getByRole("button", { name: "Add line" }).first().click();
  await expect(page.getByRole("cell", { name: "$1,000.00" })).toBeVisible();
  await page.getByRole("button", { name: "Post the budget" }).click();
  await expect(page.getByText("Version 1 is posted")).toBeVisible();
  await page.getByLabel("Number of payments").selectOption("2");
  await page.getByLabel("First payment due").fill(past(40));
  await page.getByRole("button", { name: "Set payment dates" }).click();
  await expect(page.getByRole("cell", { name: "$100.00" })).toHaveCount(2);

  // A parent opens a private link with no account and votes.
  await nav(page, "Families");
  await page.getByText("Chen", { exact: true }).click();
  const href = await page.locator("details[open]").getByRole("link", { name: "See their page" }).getAttribute("href");
  const parent = await (await browser.newContext()).newPage();
  const res = await parent.goto(`http://localhost:3100${href}`);
  expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  await expect(parent.getByRole("heading", { name: "Do you approve the budget?" })).toBeVisible();
  await sound(parent, "family page");
  await parent.getByLabel("I have a question first").check();
  await parent.getByLabel("Your question").fill("Which tournament?");
  await parent.getByRole("button", { name: "Send my answer" }).click();
  await expect(parent.getByText("Your answer is recorded")).toBeVisible();
  await expect(parent.locator("body")).not.toContainText("Abara");

  // Locked, then unlocked by the test checkout.
  await nav(page, "Bank");
  await page.getByRole("link", { name: "See the Season Pass" }).click();
  await expect(page.getByText("nothing is charged")).toBeVisible();
  await page.getByRole("button", { name: "Complete test checkout" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  await expect(page.getByText("Answer 1 budget question")).toBeVisible();

  await nav(page, "Bank");
  const prev = new Date();
  prev.setUTCDate(0);
  const lm = prev.toISOString().slice(0, 7);
  const csv = `Date,Description,Withdrawals,Deposits\n${lm}-10,INTERAC E-TRANSFER RECEIVED T ABARA,,100.00\n${lm}-11,INTERAC E-TRANSFER RECEIVED ROSE OLD,,100.00\n${lm}-12,RIVERBEND TOURNEY,150.00,\n`;
  const upload = async () => {
    await page.getByLabel("CSV file").setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.getByRole("button", { name: "Import file" }).click();
  };
  await upload();
  await expect(page.getByText("3 new rows.")).toBeVisible();
  await page.getByRole("button", { name: "Confirm 1 clear match" }).click();
  await expect(page.getByTestId("bank-row")).toHaveCount(2);
  const rose = page.getByTestId("bank-row").filter({ hasText: "ROSE OLD" });
  await expect(rose).toContainText("Not sure");
  await rose.getByRole("combobox").selectOption({ label: "Gill" });
  await rose.getByRole("button", { name: /^Confirm/ }).click();
  await expect(page.getByTestId("bank-row")).toHaveCount(1);
  await page.getByRole("combobox", { name: "What is this?" }).selectOption({ label: "Tournaments" });
  await page
    .getByTestId("bank-row")
    .getByRole("button", { name: /^Confirm/ })
    .click();
  await expect(page.getByText("Every imported row is dealt with.")).toBeVisible();
  await upload();
  await expect(page.getByText("0 new rows. 3 already imported.")).toBeVisible();

  await nav(page, "Ledger");
  await page
    .locator("li")
    .filter({ hasText: "RIVERBEND" })
    .locator("input[type=file]")
    .setInputFiles({ name: "r.png", mimeType: "image/png", buffer: await page.screenshot() });
  await expect(page.getByRole("link", { name: "Receipt 1" })).toBeVisible();
  const receipt = await page.request.get((await page.getByRole("link", { name: "Receipt 1" }).getAttribute("href"))!);
  expect(receipt.headers()["content-type"]).toBe("image/jpeg");
  expect(receipt.headers()["content-security-policy"]).toContain("sandbox");

  await nav(page, "Statements");
  await page.getByLabel(/^Bank balance on/).fill("49");
  await page.getByRole("button", { name: "Check against the bank" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "differ by $1.00" })).toBeVisible();
  await page.getByLabel(/^Bank balance on/).fill("50");
  await page.getByRole("button", { name: "Check against the bank" }).click();
  await expect(page.getByText("The books match the bank.")).toBeVisible();
  await sound(page, "statement");

  await nav(page, "Settings");
  const dl = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download ledger" }).click();
  const text = await (await (await dl).createReadStream()).toArray();
  expect(Buffer.concat(text).toString()).toContain("Gill,100.00,posted");
  expect(bad).toEqual([]);
});

test("every page is accessible and fits the screen", async ({ page }) => {
  test.setTimeout(120_000);
  const bad = watch(page);
  for (const p of ["/", "/calculator", "/pricing", "/privacy", "/terms", "/signup", "/login", "/recover"]) {
    await page.goto(p);
    await sound(page, p);
  }
  await signUp(page);
  await sound(page, "/app");
  await page.getByRole("button", { name: "Open the sample season" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const base = page.url();
  for (const p of ["", "/families", "/budget", "/ledger", "/bank", "/statement", "/close", "/settings"]) {
    await page.goto(base + p);
    await expect(page.locator("h1")).toBeVisible();
    await sound(page, `sample${p}`);
  }
  await page.goto(base);
  await page.getByRole("link", { name: "See what parents see" }).click();
  await expect(page.getByText("15 of 17 families")).toBeVisible();
  await sound(page, "team page");
  await expect(page.locator("body")).not.toContainText("Bouchard");
  await page.goto("/app/association");
  await page.getByLabel("Association name").fill("Maple Creek MHA");
  await page.getByRole("button", { name: "Create association" }).click();
  await page.getByRole("link", { name: "See the Association plan" }).click();
  await page.getByRole("button", { name: "Complete test checkout" }).click();
  await expect(page.getByText("0 of 20 teams linked")).toBeVisible();
  await sound(page, "association");
  expect(bad).toEqual([]);
});

test("a second signer joins and approves a large expense", async ({ page, browser }) => {
  await signUp(page, "Tara T");
  await page.getByRole("button", { name: "Open the sample season" }).click();
  await nav(page, "Settings");
  await page.getByRole("button", { name: "Invite a second signer" }).click();
  const link = await page.locator("code").innerText();
  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await other.getByRole("link", { name: "Create an account" }).click();
  await other.waitForURL(/\/signup\?next=/);
  await signUp(other, "Sam S");
  await other.getByRole("button", { name: "Join as Sam S" }).click();
  await expect(other.getByRole("heading", { name: "Overview" })).toBeVisible();
  await page.reload();
  await page.getByLabel("Second signer needed from").fill("300");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await nav(page, "Ledger");
  await page.getByText("Record an expense").click();
  await page.getByLabel("What it paid for").fill("Bus to Riverbend");
  await page.locator("#ex-amount").fill("450");
  await page.getByRole("button", { name: "Record expense" }).click();
  await expect(page.getByText("Waiting for a second signer to approve.")).toBeVisible();
  await other.reload();
  await other.getByRole("button", { name: "Approve Bus to Riverbend" }).click();
  await expect(other.getByRole("heading", { name: "Waiting for approval" })).toHaveCount(0);
  await other.getByRole("navigation", { name: "Team" }).getByRole("link", { name: "Ledger" }).click();
  await expect(other.getByText("Record an expense")).toHaveCount(0);
});

test("recovery code, log out and wrong password", async ({ page }) => {
  const { email, code } = await signUp(page);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("http://localhost:3100/");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "do not match" })).toBeVisible();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("heading", { name: "Use your recovery code" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Recovery code").fill(code);
  await page.getByLabel("New password").fill("a brand new password");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByTestId("recovery")).not.toHaveText(code);
});

test("strangers get nothing", async ({ page, request, browser }) => {
  await signUp(page);
  await page.getByRole("button", { name: "Open the sample season" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
  const team = page.url();
  expect((await request.get(`${team}/export?what=families`)).status()).toBe(401);
  const other = await (await browser.newContext()).newPage();
  await signUp(other);
  for (const p of ["", "/families", "/settings", "/export"]) expect((await other.goto(team + p))!.status(), p).toBe(404);
  expect((await request.get("/p/guess")).status()).toBe(404);
  expect((await request.get("/f/guess")).status()).toBe(404);
  const h = (await request.get("/")).headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(h["content-security-policy"]).not.toContain("unsafe");
  expect(h["x-powered-by"]).toBeUndefined();
  const login = await page.request.post("/login", {
    headers: { Origin: "https://evil.example", "Next-Action": "x" },
    data: "x",
    failOnStatusCode: false,
  });
  expect(login.status()).toBeGreaterThanOrEqual(400);
  await page.goto("/login?next=https://evil.example");
  await expect(page).toHaveURL(/\/app$/);
});

test("the calculator works without an account", async ({ page }) => {
  await page.goto("/calculator");
  await page.getByLabel("Tournaments").fill("4350");
  await page.getByLabel("Referees").fill("oops");
  await expect(page.getByTestId("fee")).toHaveText("—");
  await page.getByLabel("Referees").fill("600");
  await page.getByLabel("Fundraising and sponsors").fill("1,200");
  await expect(page.getByTestId("fee")).toHaveText("$221.00");
});
