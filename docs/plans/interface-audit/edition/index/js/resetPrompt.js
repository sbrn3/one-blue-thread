// resetPrompt — mockup.html main script lines 1249-1252
function resetPrompt(){
 dialog.innerHTML='<h2>Reset sample session?</h2>'+note('This clears the cards, headnotes and reading progress you changed in this preview.')+btn('confirmReset','Reset preview','danger')+btn('close','Cancel','quiet')
 if(!dialog.open)dialog.showModal()
}
