"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {chatSession}=require("../lib/chat-session");
test("chat session moderates a trusted Twitch message and removes it from history",async()=>{
 let request;
 const session=chatSession({channel:()=>"123",permissions:()=>["moderator:manage:chat_messages","moderator:manage:banned_users"],enabled:()=>true,token:async()=>"access",client:"client",confirm:async()=>true,request:async(url,options)=>{request={url,options};return new Response(null,{status:204})},changed:()=>{}});
 const e=session.add({source:"Twitch",type:"chat",name:"viewer",text:"hello",roles:[]},{channel:"123",user:"456",message:"msg-1"});
 assert.equal(e.canModerate,true);assert.equal(await session.moderate(e.id,"delete"),true);assert.equal(request.options.method,"DELETE");assert.match(request.url,/message_id=msg-1/);assert.equal(session.messages.length,0);
});
test("chat session rejects moderation of broadcaster messages",async()=>{
 const session=chatSession({channel:()=>"123",permissions:()=>["moderator:manage:chat_messages"],enabled:()=>true,token:async()=>"access",client:"client",confirm:async()=>true,request:async()=>new Response(null,{status:204}),changed:()=>{}});
 const e=session.add({source:"Twitch",type:"chat",name:"owner",text:"hello",roles:["broadcaster"]},{channel:"123",user:"123",message:"msg-2"});await assert.rejects(()=>session.moderate(e.id,"delete"),/недоступно|unavailable/);
});
