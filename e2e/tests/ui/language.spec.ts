import { expect, test } from "@playwright/test";

test.use({ locale: "zh-CN" });

test("uses the browser language and remembers the choice on the same page", async ({ page }) => {
    await page.goto("/dashboard/jobs");
    const address = page.url();
    const html = page.locator("html");

    await expect(html).toHaveAttribute("lang", "zh-CN");
    await expect(page).toHaveTitle(/^备份任务 \| /);
    await expect(page.getByRole("button", { name: "新建任务", exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "Switch to English" }).click();
    await expect(html).toHaveAttribute("lang", "en");
    await expect(page).toHaveURL(address);
    await page.reload();
    await expect(page).toHaveTitle(/^Jobs \| /);
    await expect(page.getByRole("button", { name: "New job", exact: true }).first()).toBeVisible();

    await page.getByRole("button", { name: "切换至简体中文" }).click();
    await expect(html).toHaveAttribute("lang", "zh-CN");
    await expect(page).toHaveURL(address);
    await expect(page).toHaveTitle(/^备份任务 \| /);
});

test("localizes data retention settings, the change preview and search", async ({ page }) => {
    await page.goto("/dashboard/settings?part=retention");
    const retention = page.getByRole("region", { name: "数据保留", exact: true });
    await expect(retention.getByRole("combobox")).toHaveCount(7);
    await expect(retention).not.toContainText(/Run logs|Run history|Audit log|history|entries|notifications|measurements|checks|items|runs|days|years?|Never/);
    const logs = retention.getByRole("combobox", { name: "执行日志" });
    await expect(logs).toHaveText("1 年（默认）");
    await logs.click();
    await expect(page.getByRole("option", { name: "永久保留" })).toBeVisible();
    await page.getByRole("option", { name: "2 年", exact: true }).click();
    await expect(page.getByText("执行日志从“1 年”改为“2 年”", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "放弃更改" }).click();
    await expect(logs).toHaveText("1 年（默认）");

    await page.getByRole("searchbox", { name: "搜索设置" }).fill("增量备份链");
    const hit = page.getByRole("button", { name: /数据保留.*执行记录.*增量备份链/ });
    await expect(hit.locator("mark")).toHaveText("增量备份链");
    await hit.click();
    await expect(retention.getByRole("combobox", { name: "执行记录" })).toHaveText("永久保留（默认）");

    await page.getByRole("button", { name: "Switch to English" }).click();
    await expect(page.getByRole("combobox", { name: "Run logs" })).toHaveText("1 year (default)");
    await expect(page.getByRole("combobox", { name: "Run history" })).toHaveText("Never (default)");
});
