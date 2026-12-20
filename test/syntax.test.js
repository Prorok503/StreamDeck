'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
test('Parse application, renderer, build and test JavaScript before packaging',()=>{
  const root=path.resolve(__dirname,'..');
  for(const dir of ['.','lib','public','test']){
    for(const file of fs.readdirSync(path.join(root,dir),{withFileTypes:true,recursive:dir!=='.'})){
      if(!file.isFile()||!/[.](?:c|m)?js$/.test(file.name))continue;
      const result=spawnSync(process.execPath,['--check',path.join(file.parentPath,file.name)],{encoding:'utf8'});
      assert.equal(result.status,0,result.stderr||file.name);
    }
  }
});
