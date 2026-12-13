'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./helpers');

let t;
before(async () => { t = await startApp(); });
after(async () => { await t.close(); });

test('GET / serves the website', async () => {
  const r = await t.api('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  assert.match(r.text, /EduNexa/);
  assert.match(r.headers.get('content-security-policy') || '', /default-src/);
});

test('JavaScript and CSS files are served with the right type', async () => {
  const js = await t.api('GET', '/js/main.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  const css = await t.api('GET', '/css/app.css');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);
});

test('every page module named in the router exists', async () => {
  const router = await t.api('GET', '/js/router.js');
  const pages = [...router.text.matchAll(/page: '([A-Za-z]+)'/g)].map((m) => m[1]);
  assert.ok(pages.length >= 25);
  for (const page of new Set(pages)) {
    const r = await t.api('GET', `/js/pages/${page}.js`);
    assert.equal(r.status, 200, `missing page module ${page}`);
  }
});

test('path traversal is blocked and unknown API paths stay JSON 404', async () => {
  const r = await t.api('GET', '/..%2f..%2fbackend%2fpackage.json');
  assert.notEqual(r.status, 200);
  const api = await t.api('GET', '/api/does-not-exist');
  assert.equal(api.status, 404);
  assert.equal(api.body.error.code, 'ROUTE_NOT_FOUND');
});
