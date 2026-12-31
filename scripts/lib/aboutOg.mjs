// (v0.9.4) 소개 페이지(src/AboutPage.jsx)가 보여 주는 링크 미리보기 그림의 목록. 앱 번들은 public/og를 빼되 이 그림만 남기고(prune-app-engines), 웹 빌드 전에는 파일이 있는지 본다(check-share-cards).
import { readFileSync } from "node:fs";
import { ABOUT_SHOT_LANGS } from "../about-shots.config.mjs";
export function aboutOgFiles() {
  const src = readFileSync(new URL("../../src/AboutPage.jsx", import.meta.url), "utf8");
  const slugs = ["CHAT_CARDS", "WALL_CARDS"].flatMap((n) => [...((src.match(new RegExp("const " + n + " = (\\[.*\\]);")) || [])[1] || "").matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
  const cards = [...src.matchAll(/"\/og\/" \+ l\.code \+ "\/([a-z]+)\.png"/g)].map((m) => m[1]);
  return [...slugs.flatMap((s) => ["og/master/ko/" + s + ".png", "og/master/intl/" + s + ".png"]), ...cards.flatMap((c) => ABOUT_SHOT_LANGS.map((l) => "og/" + l + "/" + c + ".png"))];
}
