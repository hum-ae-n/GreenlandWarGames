import type { FactionId, GameState, TensionLevel } from '../types/game';
import type { LeaderId } from '../components/PixelArt';
import type { GameEvt } from '../game/events';
import type { GameSession } from '../game/session';
import { getLeaderForFaction, getLeaderReaction } from '../game/leaders';
import { cosmeticPick, cosmeticRandom } from '../utils/random';
import type { LeaderTone, Moment } from './moments';

/** Unprompted remarks, used at most once every few turns. */
const REMARKS: Partial<Record<LeaderId, [LeaderTone, string][]>> = {
  trump: [
    ['greeting', "We're going to make the Arctic great again!"],
    ['greeting', "Nobody knows the Arctic better than me. Nobody."],
    ['greeting', "I've made some tremendous deals up here. Tremendous."],
    ['taunt', "Your strategy is a disaster. Total disaster!"],
    ['taunt', "Sad! Very sad strategy you've got there."],
    ['taunt', "I've seen better moves from a polar bear!"],
    ['threat', "Don't even think about touching Greenland. We called dibs."],
    ['threat', "America First means Arctic First. Remember that."],
    ['threat', "We have the best military. The best. Don't test us."],
    ['greeting', "You know what? That was actually a good move. Surprised me."],
    ['greeting', "Maybe you're not as bad as the fake news says."],
  ],
  putin: [
    ['greeting', "The Arctic has always been Russian. Always will be."],
    ['greeting', "Welcome to our northern waters, friend."],
    ['greeting', "Mother Russia watches from the permafrost."],
    ['taunt', "Your icebreakers are... cute."],
    ['taunt', "In Russia, the cold makes us stronger. You? Not so much."],
    ['taunt', "Chess was invented for minds like mine, not yours."],
    ['threat', "The Northern Sea Route is ours. Tread carefully."],
    ['threat', "Our submarines see everything under the ice."],
    ['threat', "Do not mistake patience for weakness."],
    ['threat', "Perhaps you need a reminder of Russian capabilities."],
    ['threat', "We have ways of... persuading nations to cooperate."],
  ],
  xi: [
    ['greeting', "China's Polar Silk Road extends to all nations."],
    ['greeting', "The Arctic belongs to all humanity. We will ensure it."],
    ['greeting', "Cooperation brings prosperity. Competition brings ruin."],
    ['taunt', "Your short-term thinking amuses Beijing."],
    ['taunt', "The dragon waits while others exhaust themselves."],
    ['taunt', "History favors the patient. We are very patient."],
    ['threat', "China has vital interests in the polar regions."],
    ['threat', "Our investments will outlast your presence here."],
    ['threat', "Do not underestimate Chinese resolve."],
    ['greeting', "Interesting strategy. We are watching closely."],
    ['greeting', "The balance of power shifts like ice floes."],
  ],
  kim: [
    ['greeting', "The Glorious Leader greets you from Pyongyang!"],
    ['greeting', "Even the Arctic trembles before our might!"],
    ['greeting', "Juche spirit conquers all climates!"],
    ['taunt', "Your imperialist tactics will fail!"],
    ['taunt', "The DPRK laughs at your pathetic strategies!"],
    ['taunt', "We have weapons you cannot imagine!"],
    ['threat', "Threaten us and face TOTAL ANNIHILATION!"],
    ['threat', "Our missiles can reach anywhere. Remember that."],
  ],
  carney: [
    ['greeting', "Canada sees value in Arctic cooperation."],
    ['greeting', "The Northwest Passage is Canadian territory. But let's discuss."],
    ['greeting', "A sensible approach benefits everyone."],
    ['threat', "Canadian sovereignty is not negotiable."],
    ['threat', "Our Arctic investments are substantial. We'll protect them."],
    ['threat', "Let's keep this within reasonable bounds."],
    ['negotiation', "Perhaps we could discuss sustainable development terms?"],
    ['negotiation', "Economic cooperation yields better returns than conflict."],
  ],
  frederiksen: [
    ['greeting', "Greenland is not for sale. Let's move on."],
    ['greeting', "Denmark stands with our Arctic partners."],
    ['greeting', "The Nordic countries will work together on this."],
    ['threat', "Greenland's people will decide Greenland's future."],
    ['threat', "Do not mistake small nations for weak ones."],
    ['greeting', "Interesting developments in the region today."],
    ['greeting', "We're monitoring the situation carefully."],
  ],
  macron: [
    ['greeting', "France brings European unity to Arctic affairs."],
    ['greeting', "Liberté, égalité, even in the Arctic!"],
    ['greeting', "Europe must speak with one voice here."],
    ['greeting', "The climate crisis makes Arctic diplomacy urgent."],
    ['greeting', "We must balance development with preservation."],
    ['taunt', "Your approach lacks... how you say... finesse."],
    ['taunt', "Perhaps consider the European perspective?"],
  ],
  scholz: [
    ['greeting', "Germany seeks stability in all regions."],
    ['greeting', "Economic cooperation benefits everyone."],
    ['greeting', "Let us approach this systematically."],
    ['greeting', "The data suggests a different approach might work."],
    ['greeting', "Have you considered the long-term implications?"],
    ['threat', "Energy security concerns us all."],
    ['threat', "Germany cannot accept unilateral changes."],
  ],
  starmer: [
    ['greeting', "Britain maintains interests in polar regions."],
    ['greeting', "The Commonwealth has Arctic territories too."],
    ['greeting', "We're committed to rules-based order."],
    ['greeting', "The situation requires careful consideration."],
    ['greeting', "Britain is watching developments closely."],
  ],
  nato_chief: [
    ['greeting', "NATO stands ready to defend the North."],
    ['greeting', "Article 5 applies even in the Arctic."],
    ['greeting', "Allied unity is our strength."],
    ['threat', "Military buildups concern the Alliance."],
    ['threat', "We will respond to any aggression."],
    ['threat', "NATO's northern flank is well defended."],
    ['greeting', "The security situation requires vigilance."],
    ['greeting', "We're enhancing Arctic surveillance capabilities."],
  ],
  eu_president: [
    ['greeting', "The European Union seeks multilateral solutions."],
    ['greeting', "Environmental protection must come first."],
    ['greeting', "Europe will not be sidelined in Arctic affairs."],
    ['greeting', "Brussels is preparing a comprehensive Arctic strategy."],
    ['greeting', "Climate change affects us all equally."],
  ],
  store: [
    ['greeting', "Norway has centuries of Arctic experience."],
    ['greeting', "Svalbard is governed by international treaty."],
    ['greeting', "We know these waters better than anyone."],
    ['threat', "Norwegian sovereignty is absolute in our waters."],
    ['threat', "Our Coast Guard is always watching."],
  ],
  stubb: [
    ['greeting', "Finland brings Arctic expertise to the table."],
    ['greeting', "We're an Arctic nation through and through."],
    ['greeting', "Cooperation beats confrontation every time."],
    ['greeting', "The situation in the High North is evolving."],
    ['greeting', "Nordic cooperation remains essential."],
  ],
  modi: [
    ['greeting', "India's Arctic research program grows stronger!"],
    ['greeting', "1.4 billion people have interests in climate change."],
    ['greeting', "The Global South has a voice in Arctic matters."],
    ['greeting', "What happens in the Arctic affects Mumbai."],
    ['greeting', "India seeks observer status and respect."],
  ],
  erdogan: [
    ['greeting', "Turkey controls the straits. Remember that."],
    ['greeting', "A new Turkish century dawns, even in the Arctic!"],
    ['greeting', "Do not underestimate Ankara's reach."],
    ['taunt', "Your Western games do not impress us."],
    ['taunt', "Turkey goes its own way, always."],
  ],
  indigenous_elder: [
    ['greeting', "Our ancestors walked this ice for millennia."],
    ['greeting', "The land speaks to those who listen."],
    ['greeting', "We are the original Arctic peoples."],
    ['threat', "You exploit what we have protected for generations."],
    ['threat', "The spirits of the ice are angry."],
    ['threat', "This land has a memory longer than your nations."],
    ['greeting', "The ice tells us change is coming."],
    ['greeting', "Your machines disturb the ancient balance."],
    ['greeting', "The caribou migrate differently now. Do you notice?"],
  ],
  lukashenko: [
    ['greeting', "Belarus stands with our Russian brothers!"],
    ['greeting', "The last dictator of Europe, they call me. I call it strength!"],
    ['greeting', "Minsk sees everything. We are not to be ignored!"],
    ['taunt', "You think sanctions hurt us? We only grow stronger!"],
    ['taunt', "Western weakness is amusing to watch!"],
    ['taunt', "Your democracies are chaos. Order is power!"],
    ['threat', "Do not provoke the Union State!"],
    ['threat', "Belarus has capabilities you know nothing about!"],
    ['threat', "We will support our allies with everything we have!"],
    ['threat', "Push us and face the consequences!"],
    ['threat', "Nuclear weapons are stationed on our soil. Remember that!"],
  ],
};

/** What a leader says when the player opens a conversation, by how tense things are. */
const TALK: Partial<Record<LeaderId, Record<TensionLevel, string[]>>> = {
  trump: {
    cooperation: ["Great relationship! The best. Let's keep it that way.", "America and your nation - tremendous partnership!"],
    competition: ["We're watching you. America First, remember that.", "Don't try anything funny. We're negotiating, that's all."],
    confrontation: ["This is unacceptable! Very unfair treatment!", "You're making a big mistake. Huge mistake."],
    crisis: ["Back off NOW or face consequences! Serious consequences!", "This is your last warning. Believe me."],
    conflict: ["You wanted a fight? You got one! America will win!", "Total disaster for you. We're going to win bigly!"],
  },
  putin: {
    cooperation: ["Our partnership serves both nations well.", "Russia values stability. Continue this path."],
    competition: ["The Arctic is Russia's destiny. Remember this.", "We observe your moves with... interest."],
    confrontation: ["You test Russian patience. This is unwise.", "Our submarines see everything. Think carefully."],
    crisis: ["One more step and you will regret it deeply.", "Russia does not bluff. Stand down."],
    conflict: ["You have chosen war. Russia never loses.", "The consequences will be severe and permanent."],
  },
  xi: {
    cooperation: ["Friendly relations benefit global stability.", "Mutual respect leads to mutual prosperity."],
    competition: ["China's interests in the Arctic are legitimate.", "Consider the long-term implications of your actions."],
    confrontation: ["Beijing is concerned by recent provocations.", "The dragon's patience is not infinite."],
    crisis: ["This path leads only to mutual destruction.", "China will defend its core interests. Final warning."],
    conflict: ["You have forced China's hand. History will judge.", "The Middle Kingdom will prevail as always."],
  },
  eu_president: {
    cooperation: ["Our relations with Europe are strengthened through cooperation.", "The Union values this partnership."],
    competition: ["Europe has legitimate Arctic interests too.", "We seek multilateral solutions."],
    confrontation: ["Brussels is concerned by these developments.", "European unity will prevail."],
    crisis: ["The EU will not be intimidated.", "We demand immediate de-escalation."],
    conflict: ["Europe stands united against aggression.", "You face the combined will of 27 nations."],
  },
  carney: {
    cooperation: ["A sensible approach. Canada values stability.", "Cooperation yields the best returns for all."],
    competition: ["The Northwest Passage is Canadian. That's non-negotiable.", "Let's discuss this rationally."],
    confrontation: ["This isn't a sustainable position for either of us.", "Reconsider - the costs outweigh the benefits."],
    crisis: ["Canada will protect its interests. Don't test our resolve.", "You're forcing an economic response."],
    conflict: ["Canada didn't seek this, but we'll defend our sovereignty.", "The Arctic is our home. We know it well."],
  },
};

/** Automatic lines are at least this many turns apart. */
const LINE_GAP = 3;
const REMARK_CHANCE = 0.45;

let lineCount = 0;

export const leaderMoment = (leaderId: LeaderId, tone: LeaderTone, message?: string): Moment => ({
  key: `leader:${++lineCount}`,
  kind: 'leader',
  leaderId,
  tone,
  message: message ?? getLeaderReaction(leaderId, tone),
});

export const greetingFor = (faction: FactionId): Moment =>
  leaderMoment(faction === 'russia' ? 'trump' : 'putin', 'greeting');

const TONE_BY_TENSION: Record<TensionLevel, LeaderTone> = {
  cooperation: 'greeting',
  competition: 'negotiation',
  confrontation: 'threat',
  crisis: 'threat',
  conflict: 'threat',
};

/** The player asked to speak with a rival. */
export const talkTo = (game: GameState, faction: FactionId): Moment | null => {
  const leaderId = getLeaderForFaction(faction);
  if (!leaderId) return null;
  const level = game.relations.find(
    r => r.factions.includes(faction) && r.factions.includes(game.playerFaction),
  )?.tensionLevel ?? 'competition';
  const lines = TALK[leaderId]?.[level];
  return leaderMoment(leaderId, TONE_BY_TENSION[level], lines && cosmeticPick(lines));
};

const reactionTo = (events: GameEvt[], player: FactionId): Moment | null => {
  for (const evt of events) {
    if (evt.kind === 'battle') {
      const { attacker, defender, success } = evt.data;
      if (attacker !== player && defender !== player) continue;
      const leaderId = getLeaderForFaction(attacker === player ? defender : attacker);
      const playerWon = attacker === player ? success : !success;
      if (leaderId) return leaderMoment(leaderId, playerWon ? 'defeat' : 'victory');
    }
    if (evt.kind === 'tension' && (evt.data.to === 'crisis' || evt.data.to === 'conflict')) {
      const other = evt.data.with === player ? evt.actor : evt.data.with;
      const leaderId = other === 'world' ? null : getLeaderForFaction(other);
      // A relation cooling down through "crisis" is not a reason to threaten anyone.
      if (leaderId && other !== player && evt.data.from !== 'conflict') return leaderMoment(leaderId, 'threat');
    }
  }
  return null;
};

/** At most one automatic line every few turns: a reaction if something happened, else a passing remark. */
export const automaticLine = (
  { game }: GameSession,
  events: GameEvt[],
  lastLineTurn: number,
  endedTurn: boolean,
): Moment | null => {
  if (game.outcome || game.turn - lastLineTurn < LINE_GAP) return null;
  const reaction = reactionTo(events, game.playerFaction);
  if (reaction) return reaction;
  if (!endedTurn || cosmeticRandom() > REMARK_CHANCE) return null;
  const own = getLeaderForFaction(game.playerFaction);
  const speakers = (Object.keys(REMARKS) as LeaderId[]).filter(id => id !== own);
  const speaker = cosmeticPick(speakers);
  const [tone, message] = cosmeticPick(REMARKS[speaker]!);
  return leaderMoment(speaker, tone, message);
};
