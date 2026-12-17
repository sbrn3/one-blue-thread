// families — mockup.html main script lines 266-277
const families={
 river:'psalms isaiah jeremiah ezekiel amos micah joel zechariah matthew',
 sea:'mark luke jonah acts 1peter 2peter',
 fields:'ruth deuteronomy judges hosea habakkuk james',
 desert:'exodus leviticus numbers job nahum zephaniah malachi',
 peaks:'joshua 1samuel 2samuel 1kings 2kings obadiah haggai hebrews',
 stars:'genesis daniel revelation jude',
 garden:'proverbs ecclesiastes songofsolomon 1timothy 2timothy titus philemon',
 vines:'john 1john 2john 3john galatians colossians',
 city:'1chronicles 2chronicles ezra nehemiah esther lamentations romans 1corinthians 2corinthians ephesians philippians 1thessalonians 2thessalonians'
}
for(const [family,books] of Object.entries(families))for(const b of books.split(' '))byBook[b]=family
