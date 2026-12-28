// Pure parsing for scripts/catch-me-up.mjs — no git, gh, or filesystem access here.

export const MARKERS=['✅','🔨','📋','❄️'];
const OPEN=new Set(['🔨','📋']);

const markerOf=(text)=>{
  let best=null;
  for(const marker of MARKERS){
    const at=text.indexOf(marker);
    if(at!==-1&&(best===null||at<best.at))best={marker,at};
  }
  return best?.marker??null;
};

const clean=(text)=>text.replace(/\s+/g,' ').trim();

/** Splits markdown into items: top-level bullets (with their indented continuation lines) and table rows. */
export function markdownItems(markdown){
  const items=[];
  let current=null;
  let section='';
  markdown.split(/\r?\n/).forEach((line,index)=>{
    const heading=/^#{1,6}\s+(.*)$/.exec(line);
    if(heading){current=null;section=heading[1].trim();return;}
    if(/^[-*]\s+/.test(line)||/^\|/.test(line)){
      current={section,line:index+1,text:line};
      items.push(current);
      if(/^\|/.test(line))current=null;
      return;
    }
    if(current&&/^\s+\S/.test(line)){current.text+=`\n${line}`;return;}
    current=null;
  });
  return items.map((item)=>({...item,marker:markerOf(item.text)}));
}

/** References an item names: `#n` / `PR #n` / `PRs #11–#17`, backticked branch names, backticked SHAs. */
export function referencesIn(text){
  const numbers=new Set();
  for(const match of text.matchAll(/(?<![\w&])#(\d+)\b(?:\s*[–-]\s*#?(\d+)\b)?/g)){
    const start=Number(match[1]);
    const end=match[2]?Number(match[2]):start;
    for(let n=start;n<=end&&n-start<50;n++)numbers.add(n);
  }
  const branches=new Set();
  const shas=new Set();
  for(const match of text.matchAll(/`([^`\s]+)`/g)){
    const token=match[1];
    if(/^(feat|fix|chore|docs|refactor|test|perf|build|ci)\/[\w.\-/]+$/.test(token))branches.add(token);
    else if(/^[0-9a-f]{7,40}$/.test(token))shas.add(token);
  }
  return {numbers:[...numbers],branches:[...branches],shas:[...shas]};
}

/** Open (🔨/📋) items that reference something already merged, closed, or on main. */
export function staleOpenItems(items,{prs,issues,mergedBranches,shaOnMain}){
  const findings=[];
  for(const item of items){
    if(!OPEN.has(item.marker))continue;
    const refs=referencesIn(item.text);
    const evidence=[];
    for(const n of refs.numbers){
      const pr=prs.get(n);
      if(pr?.state==='MERGED')evidence.push(`PR #${n} merged`);
      else if(!pr&&issues.get(n)==='CLOSED')evidence.push(`#${n} closed`);
    }
    for(const branch of refs.branches)if(mergedBranches.has(branch))evidence.push(`\`${branch}\` merged`);
    for(const sha of refs.shas)if(shaOnMain(sha))evidence.push(`\`${sha}\` on main`);
    if(evidence.length)findings.push({line:item.line,marker:item.marker,summary:summarize(item.text),evidence});
  }
  return findings;
}

export function summarize(text,limit=90){
  const flat=clean(text.replace(/^\s*[-*|]\s*/,'').replace(/\*\*/g,''));
  return flat.length>limit?`${flat.slice(0,limit-1)}…`:flat;
}

/** Slugs in the docs/plans/README.md ledger table, in order and with repeats. Reads `slug` and `[slug](slug/plan.html)`. */
export function ledgerSlugs(ledgerMarkdown){
  const slugs=[];
  for(const line of ledgerMarkdown.split(/\r?\n/)){
    const cells=line.split('|').map((cell)=>cell.trim());
    if(cells.length<5)continue;
    const slug=/^\[([a-z0-9-]+)\]\([^)]*\)$/.exec(cells[1])?.[1]??cells[1];
    if(!/^[a-z0-9][a-z0-9-]*$/.test(slug)||slug==='slug')continue;
    slugs.push(slug);
  }
  return slugs;
}

/** Slugs the ledger lists more than once, and plan folders it doesn't list. */
export function planDrift(ledger,folders){
  const counts=new Map();
  for(const slug of ledger)counts.set(slug,(counts.get(slug)??0)+1);
  const drift=[];
  for(const [slug,count] of counts)if(count>1)drift.push(`\`${slug}\`: listed ${count} times in the plans ledger`);
  for(const slug of folders)if(!counts.has(slug))drift.push(`\`docs/plans/${slug}/\`: missing from the plans ledger`);
  return drift;
}

/** The STATUS.md "Needs the owner" bullets, each flattened to one line. */
export function ownerItems(statusMarkdown){
  return markdownItems(statusMarkdown)
    .filter((item)=>/^needs the owner$/i.test(item.section)&&/^[-*]\s+/.test(item.text))
    .map((item)=>clean(item.text.replace(/^[-*]\s+/,'').replace(/\*\*/g,'')));
}

export function journalHeadings(journalMarkdown,count=3){
  return [...journalMarkdown.matchAll(/^##\s+(.+?)\s*$/gm)].slice(0,count).map((match)=>match[1]);
}
