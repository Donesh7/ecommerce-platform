const { copyFileSync } = require('node:fs');
const { resolve } = require('node:path');

copyFileSync(resolve(__dirname, '../prisma/schema.prisma'), resolve(__dirname, '../prisma-tidb/schema.prisma'));
