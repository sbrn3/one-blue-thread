import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { tokens, type LightPalette } from '../ui/tokens';
import type { ResourceBlock, ResourceInline } from './types';

// A palette recolours the text for the reading light (S11b: VerseContextSheet on the reader).
// Omitted, the original fixed colours, for the Library's dictionary on its own paper.
function Inline({ part, onOpenArticle, palette }: { part:ResourceInline; onOpenArticle?:(id:string)=>void; palette?:LightPalette }) {
  const reference=[styles.reference, palette && { color:palette.muted }];
  if (typeof part === 'string') return <>{part}</>;
  if (part.t === 'em') return <Text style={styles.em}>{part.v}</Text>;
  if (part.t === 'ref') return <Text style={reference}>{part.v}</Text>;
  // No documented 44pt alternate route to this specific article exists
  // from inside another article's body (unlike ScriptureZone's inline
  // terms, which always resolve via VerseContextSheet's Dictionary
  // chips) — promoted with an explicit accessibilityLabel. Text has no
  // typed `hitSlop` in this RN version, and wrapping it in a Pressable
  // would break the surrounding inline prose flow.
  return onOpenArticle ? (
    <Text accessibilityRole="link" accessibilityLabel={`Open dictionary article ${part.v}`} accessibilityHint="Opens another dictionary article" style={[styles.link, palette && { color:palette.accent }]} onPress={()=>onOpenArticle(part.id)}>{part.v}</Text>
  ) : <Text style={reference}>{part.v}</Text>;
}

export function ResourceText({ content, onOpenArticle, palette }: { content:ResourceBlock[]; onOpenArticle?:(id:string)=>void; palette?:LightPalette }) {
  const ink=palette && { color:palette.ink };
  return <View style={styles.wrap}>{content.map((block,index) => {
    if (block.t === 'omit') return <Text key={index} style={[styles.omit, palette && { color:palette.muted }]}>{block.c.map((part,i)=><Inline key={i} part={part} palette={palette}/>)}</Text>;
    const rendered=<Text style={[styles.body,block.t==='h'&&styles.heading,ink]}>{block.c.map((part,i)=><Fragment key={i}><Inline part={part} onOpenArticle={onOpenArticle} palette={palette}/></Fragment>)}</Text>;
    if(block.t==='li')return <View key={index} style={styles.listItem}><Text style={[styles.bullet,ink]}>{'\u2022'}</Text>{rendered}</View>;
    return <View key={index}>{rendered}</View>;
  })}</View>;
}

const styles = StyleSheet.create({
  // edition-fidelity F4: the notes and articles in Schibsted at the mockup's
  // 1.62 leading; a heading inside them is a Newsreader subhead.
  wrap:{ gap:14 },
  body:{ fontFamily:tokens.font.display, fontSize:16, lineHeight:26, color:tokens.color.ink },
  heading:{ fontFamily:tokens.font.scripture, fontSize:21, lineHeight:26, fontWeight:'500', letterSpacing:-0.4 },
  em:{ fontFamily:tokens.font.display, fontStyle:'italic' },
  reference:{ color:tokens.color.ink60 },
  link:{ color:tokens.color.thread, textDecorationLine:'underline' },
  omit:{ fontFamily:tokens.font.display, fontStyle:'italic', fontSize:13, lineHeight:20, color:tokens.color.ink40 },
  listItem:{ flexDirection:'row', paddingRight:12 },
  bullet:{ fontFamily:tokens.font.display, fontSize:16, lineHeight:26, color:tokens.color.ink, marginRight:8 },
});
