// 这个 fork 的更新渠道指向自己的 GitHub 仓库；beta/zip 与发行查询都从这里取。
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOURCE_REPO, UPSTREAM_REPO, archiveZipUrl, archiveTarballUrl } from "../lib/update-net.js";
import { REPOSITORY } from "../lib/community.js";

test("update sources point at this fork repository", () => {
  assert.equal(SOURCE_REPO, "diya-he/dsh-purge");
  assert.equal(UPSTREAM_REPO, SOURCE_REPO);
  assert.equal(REPOSITORY, SOURCE_REPO);
});

test("archive URLs point at the fork repository, not the old upstream", () => {
  for (const url of [archiveZipUrl("v1.6.36"), archiveTarballUrl("v1.6.36")]) {
    assert.match(url, /diya-he\/dsh-purge/);
    assert.doesNotMatch(url, /kingcharleslzy-ai|YuJunZhiXue/);
  }
});
