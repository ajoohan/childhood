import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 빌드 결과로 서비스 워커(dist/sw.js)를 만든다: 어떤 파일을 기기에 저장할지와 버전(내용의 해시)을 채운다.
function serviceWorker() {
  return {
    name: "childhood-sw",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      const hash = createHash("sha256");
      const files = ["/"];
      let entry = "";
      for (const f of Object.values(bundle)) {
        if (f.fileName === "index.html") hash.update(f.source);
        if (!/\.(js|css)$/.test(f.fileName)) continue; // 글꼴 조각(90개)은 쓸 때 저장한다
        if (f.isEntry) entry = f.fileName;
        if (f.type === "chunk" && Object.keys(f.modules).some((m) => m.includes("@supabase"))) continue; // 계정을 켤 때만 쓰는 큰 파일
        files.push("/" + f.fileName);
      }
      for (const name of readdirSync("public/img")) {
        if (!/\.(webp|svg)$/.test(name)) continue;
        files.push("/img/" + name);
        hash.update(readFileSync("public/img/" + name));
      }
      const template = readFileSync("src/sw.template.js", "utf8");
      hash.update(files.join()).update(template);
      this.emitFile({
        type: "asset",
        fileName: "sw.js",
        source: template
          .replace("__VERSION__", hash.digest("hex").slice(0, 12))
          .replace("__ENTRY__", entry)
          .replace("__FILES__", JSON.stringify(files)),
      });
    },
  };
}

// 개발 시 Vite(5173)가 /api 요청을 Express(3000)로 프록시한다.
// 빌드하면 dist/ 로 나오고, 배포에선 Express가 dist/ 를 서빙한다.
export default defineConfig({
  plugins: [react(), serviceWorker()],
  build: { outDir: "dist" },
  server: {
    proxy: {
      "/api": "http://localhost:3000",
      "/ops": "http://localhost:3000",
      "/about": "http://localhost:3000",
    },
  },
});
