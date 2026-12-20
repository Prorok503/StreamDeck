'use strict';
const config=require('./package.json').build;
const {ids}=require('./lib/providers');
const get=require('./lib/private-oauth').privateOAuth(ids);
if(!get('yt')||!get('da'))throw Error('Private OAuth defaults missing or Client ID mismatch');
module.exports={...config,files:[...config.files,'oauth.private.json'],publish:null,
  directories:{output:'dist-private'},artifactName:'LSC-PRIVATE-DO-NOT-SHARE-${version}.${ext}'};
