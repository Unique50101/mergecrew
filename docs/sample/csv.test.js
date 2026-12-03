'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
test('normalize semicolon-delimited values',()=>assert.equal(require('./normalize')('one;two;three'),'one,two,three'));
test('sum values, including empty input',()=>{const total=require('./total');assert.equal(total([2,3,7]),12);assert.equal(total([]),0);});
test('label a total',()=>assert.equal(require('./label')(12),'Total: 12'));
