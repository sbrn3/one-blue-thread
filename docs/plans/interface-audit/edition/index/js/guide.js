// guide — mockup.html main script lines 1238-1248
function guide(){
 dialog.innerHTML=`<div class="spread"><h2>Try the app</h2>${ib('close','close','Close')}</div>
 <p>Each phone is interactive. They share one sample library. Choose a scene to reset the views and keep your changes.</p>
 <p><b>Art &amp; motion</b> lets you change the passage and light or replay the opening and seal. The date in Read opens the light controls.</p>
 <p><b>Read</b> a chapter. Select a verse to look it up or put it in Memory. At the end, seal the reading to weave a row into your cloth.</p>
 <p><b>Review</b> with Space to reveal and 1–4 to grade. Space again chooses Good. Press Z to undo or Esc to leave. Choose Again and finish the queue to try a learning break.</p>
 <p><b>Library</b> lets you search all 66 books, return to a headnote or open saved verses.</p>
 ${letterpress?'<p>Use the reference on the shelf to resume at the top visible verse. Tap the sky for reading light, or slide across it to try the four settings. Book covers and Show answer also accept a short horizontal drag.</p>':''}
 <p class="small">Your sample session stays in this browser tab. Review intervals illustrate the interaction. No app data is read or changed.</p>`+btn('close','Continue')+btn('welcome','Try first use','quiet')
 if(!dialog.open)dialog.showModal()
}
