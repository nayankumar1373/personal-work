'use strict';
const { load } = require('../src/config/env');
const { createDb } = require('../src/db/pool');
const { createApp } = require('../src/app');

let cachedHandler;

module.exports = async (req, res) => {
  if (!cachedHandler) {
    const config = load();
    const db = createDb(config);
    const { handler } = createApp({ config, db });
    cachedHandler = handler;
  }
  return cachedHandler(req, res);
};