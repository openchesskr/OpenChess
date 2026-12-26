#!/usr/bin/env node
/** (v0.9.1, BUG-315) 안드로이드 서명 키 만들기. 처음 한 번만 실행한다: npm run android:key
 *  JDK나 Android Studio 없이 Node만으로 만든다(PKCS12, RSA 4096, 유효 기간 50년. Play는 2033년 이후까지 유효한 키를 요구한다).
 *  만드는 파일(모두 .gitignore에 등록, 저장소에 올리지 않는다)
 *   · android/openchess-upload.keystore : 서명 키. 잃어버리면 안 된다
 *   · android/keystore.properties       : PC에서 빌드할 때 build.gradle이 읽는 비밀번호
 *   · android/signing-secrets.txt       : GitHub Secrets에 붙여 넣을 두 값
 *  이미 키가 있으면 아무것도 바꾸지 않고 멈춘다(키가 바뀌면 깔려 있는 앱을 업데이트할 수 없다). */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import forge from "node-forge";

const dir = process.argv[2] || fileURLToPath(new URL("../android", import.meta.url));
const ALIAS = "openchess", files = ["openchess-upload.keystore", "keystore.properties", "signing-secrets.txt"].map((f) => join(dir, f));
const found = files.slice(0, 2).filter((f) => existsSync(f));
if (found.length) { console.error("✖ 이미 서명 키가 있어 멈춤(덮어쓰면 지금 깔린 앱을 업데이트할 수 없음):\n  " + found.join("\n  ")); process.exit(1); }

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 4096, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const key = forge.pki.privateKeyFromPem(privateKey), cert = forge.pki.createCertificate();
cert.publicKey = forge.pki.publicKeyFromPem(publicKey);
cert.serialNumber = "01" + randomBytes(8).toString("hex");
cert.validity.notBefore = new Date(Date.now() - 864e5);
cert.validity.notAfter = new Date(Date.now()); cert.validity.notAfter.setFullYear(cert.validity.notAfter.getFullYear() + 50);
const name = [{ name: "commonName", value: "OpenChess" }, { name: "organizationName", value: "OpenChess" }, { name: "countryName", value: "KR" }];
cert.setSubject(name); cert.setIssuer(name);
cert.sign(key, forge.md.sha256.create());

const password = randomBytes(24).toString("hex");   // 영문·숫자만: properties 파일과 셸에서 따로 처리할 글자가 없다
const p12 = Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(key, [cert], password, { friendlyName: ALIAS, algorithm: "aes256" })).getBytes(), "binary");
const sha256 = forge.md.sha256.create().update(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()).digest().toHex().toUpperCase().match(/../g).join(":");

mkdirSync(dir, { recursive: true });
const save = (f, data) => writeFileSync(f, data, { mode: 0o600, flag: "wx" });
save(files[0], p12);
save(files[1], ["storeFile=openchess-upload.keystore", "storePassword=" + password, "keyAlias=" + ALIAS, "keyPassword=" + password, ""].join("\n"));
writeFileSync(files[2], ["GitHub 저장소 Settings → Secrets and variables → Actions → Secrets 탭 → New repository secret", "두 개를 만들고, 이름과 값을 그대로 붙여 넣는다(Variables 탭이 아님). 넣은 뒤 이 파일은 지운다.", "",
  "[이름] ANDROID_KEYSTORE_PASSWORD", "[값]", password, "", "[이름] ANDROID_KEYSTORE_BASE64", "[값]", p12.toString("base64"), ""].join("\r\n"), { mode: 0o600 });
console.log("✔ 서명 키를 만들었다\n  키 파일: " + files[0] + "\n  비밀번호: " + files[1] + "\n  GitHub에 넣을 값: " + files[2] + "\n  지문(SHA-256, 공개해도 되는 값): " + sha256
  + "\n\n지금 할 일\n  1. 키 파일과 keystore.properties를 클라우드나 USB 등 다른 곳에 복사해 둔다.\n  2. signing-secrets.txt의 안내대로 GitHub Secrets 두 개를 넣고, 넣은 뒤 그 파일을 지운다.\n  세 파일은 채팅, GitHub 코드, 다른 사람에게 보내지 않는다.");
