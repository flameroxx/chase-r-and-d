// Somente leitura de texto. Nenhum módulo do portal é importado ou executado.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const read = path => readFileSync(path, "utf8");
const client = read("public/portal/portal.mjs");
const rules = read("public/portal/rules.mjs");
const routes = read("config/routes.rb");
const app = read("config/application.rb");
const view = read("app/views/portal/index.html.erb");

test("sintaxe dos módulos, sem execução", () => {
  for (const name of ["portal", "rules"]) {
    execFileSync(process.execPath, ["--check", "public/portal/" + name + ".mjs"]);
  }
});

test("referências dos módulos e ativos da interface", () => {
  const names = s => s.split(",").map(x => x.trim()).sort();
  assert.deepEqual(names(client.match(/import \{(.*?)\}/)[1]), names(rules.match(/export \{(.*?)\}/)[1]));
  for (const page of [view, read("app/views/sessions/new.html.erb")]) {
    for (const [, path] of page.matchAll(/(?:src|href)="(\/portal\/[^"]+)"/g)) {
      assert.ok(read("public" + path).length > 0);
    }
  }
  assert.match(client, /name="photos\[\]"/);
  assert.match(rules, /getAll\('photos\[\]'\)/);
});

test("controladores e ações das rotas do portal", () => {
  const expected = { portal: ["show"], products: ["create","show","file","update_field"],
    suppliers: ["create","rules"], payments: ["index"], drops: ["index","create"] };
  for (const [resource, actions] of Object.entries(expected)) {
    assert.ok(routes.includes(resource));
    const source = read("app/controllers/api/" + resource + "_controller.rb");
    for (const action of actions) assert.ok(source.includes("def " + action + "\n"));
  }
  for (const field of ["fields/:field", "file/:field/:version"]) assert.ok(routes.includes(field));
  assert.match(routes, /namespace :api, defaults: \{ format: :json \}/);
});

test("proteções da sessão e dos anexos declaradas", () => {
  const base = read("app/controllers/application_controller.rb");
  assert.match(base, /protect_from_forgery with: :exception/);
  assert.match(base, /before_action :authenticate_user!/);
  assert.match(client, /X-CSRF-Token/);
  assert.match(view, /csrf_meta_tags/);
  assert.match(app, /active_storage\.draw_routes = false/);
  assert.match(read("app/controllers/api/products_controller.rb"), /current_user\.visible_products\.find_by!/);
  assert.match(read("app/services/portal/upload.rb"), /Marcel::MimeType/);
});

test("bancos separados e URLs genéricas bloqueadas", () => {
  const db = read("config/database.yml");
  assert.match(db, /adapter: mysql2/);
  assert.match(db, /database: chase_rd_test/);
  assert.match(db, /database: chase_rd_development/);
  assert.match(db, /RD_DB_NAME/);
  assert.match(db, /ssl_mode: verify_identity/);
  assert.match(db, /ENV\["DATABASE_URL"\].*PRIMARY_DATABASE_URL/);
  assert.match(read("config/initializers/sidekiq.rb"), /RD_REDIS_URL/);
});

test("sem dependência do backend anterior ou arquivos de importação", () => {
  for (const dir of ["app", "public", "db", "config", "lib"]) {
    for (const item of readdirSync(dir, { recursive:true, withFileTypes:true })) {
      if (item.isDirectory()) continue;
      const path = item.parentPath + "/" + item.name;
      assert.ok(item.isFile() && !/\.(json|sql|zip|pdf|webp|pem|key|csv|xlsx)$/i.test(path), path);
      assert.ok(!/oai-authenticated|chatgpt|test-data|env\.BUCKET|env\.DB|honey|[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}|[A-Za-z0-9+/]{128}/i.test(read(path)), path);
    }
  }
});

test("processos de release, web e filas declarados", () => {
  assert.equal(read(".ruby-version").trim(), "4.0.10");
  assert.match(read("Gemfile"), /gem "rails", "8\.1\.4\.1"/);
  const procfile = read("Procfile");
  assert.match(procfile, /^release: bin\/rails db:migrate$/m);
  assert.match(procfile, /^web: bundle exec puma -C config\/puma.rb$/m);
  assert.match(procfile, /^worker: bundle exec sidekiq -C config\/sidekiq.yml$/m);
  assert.match(read("config/puma.rb"), /ENV\.fetch\("PORT"/);
  assert.match(routes, /get "up"/);
});
