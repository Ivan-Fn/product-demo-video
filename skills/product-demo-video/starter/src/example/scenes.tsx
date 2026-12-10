import type {SceneDef} from '../Film';
import {E, SMOOTH, sp, tw} from '../anim';
import {Chip, SectionTag, Whip} from '../components/Stage';
import {ChatWindow, ConsoleCard, Mention, ProductPage, Table} from '../components/Screens';
import {EntityGraph, type GNode} from '../components/EntityGraph';
import {EndCard, VerdictCard} from '../components/Cards';
import {useScene} from '../timing';

// The example film: a fictional retailer, Alder & Wren, its AI agent Refund Desk, and a
// fictional product, Tarnwell, that maps what agents can reach. Five scenes, about 30 s:
// the agent in chat, one role change in a vendor console, the blast radius in the product's
// graph, the before-and-after verdict, the end card. Narration is in ../../example/narration.json.
//
// Patterns to copy:
// - Every time is an anchor on a narrated word (`T.w('role')`) or a fixed lead under 0.2 s.
// - The first element of every scene is on screen by 0.2 s; scenes 2 and 4 whip in from the
//   previous scene's last frame, so no cut shows an empty stage.
// - Vendor screens (the chat, the console) fill the band between the section tag and the
//   caption, with text as large as the product's page.
// - The product's graph scene holds 4 s after its narration ends.

// ------------------------------------------------------------------ scene 1: the agent in chat
const Chat = ({t}: {t: number}) => {
  const T = useScene('s01');
  const p = sp(t, 0.05, SMOOTH);
  return (
    <div className="stage">
      <ChatWindow
        t={t}
        x={100}
        y={130}
        w={1720}
        h={790}
        p={p}
        channel="store-help"
        size={34}
        messages={[
          {at: 0.35, who: 'Refund Desk', initials: 'RD', tint: '', bot: true, text: 'I can look up orders, returns and refunds. Ask me in this channel.'},
          {at: T.w('Staff') - 0.2, who: 'Maya Lin', initials: 'ML', tint: '#2f7d6d', text: <><Mention>Refund Desk</Mention> where is order 4417?</>, badge: 'Store staff', badgeAt: T.w('Staff') + 0.3},
          {at: T.w('orders') + 0.1, who: 'Refund Desk', initials: 'RD', tint: '', bot: true, text: 'Order 4417 has shipped. It arrives in two days.'},
        ]}
      />
      <SectionTag t={t} on={0.1}>The agent</SectionTag>
    </div>
  );
};

// ------------------------------------------------------------------ scene 2: one change in the vendor console
const Console = ({t}: {t: number}) => {
  const T = useScene('s02');
  const p = sp(t, 0.0, SMOOTH);
  return (
    <div className="stage">
      <ConsoleCard x={100} y={130} w={1720} h={790} p={p} console="Cloud admin console" section="Role assignments · refund-desk-login">
        <Table
          t={t}
          size={40}
          cols={['Principal', 'Role', 'Assigned by']}
          widths={[500, 580, 540]}
          rows={[
            {cells: ['refund-desk-login', 'Order Reader', 'Setup']},
            {cells: ['refund-desk-login', 'Returns Viewer', 'Setup']},
            {at: T.w('role') - 0.1, liftAt: T.w('Payments'), tone: 'bad', cells: ['refund-desk-login', <Chip key="c" t={t} on={T.w('Payments')} size={36}>+ Payments Approver</Chip>, 'Jordan Reyes, admin']},
          ]}
        />
      </ConsoleCard>
      <SectionTag t={t} on={0.1}>The change</SectionTag>
    </div>
  );
};

// ------------------------------------------------------------------ scene 3: the blast radius in the product
const graphNodes = (T: ReturnType<typeof useScene>): GNode[] => [
  {id: 'p0', col: 0, row: 0, kind: 'PERSON', name: 'Maya Lin', tone: 'person', at: 0.2},
  {id: 'p1', col: 0, row: 1.5, kind: 'PERSON', name: 'Sam Ortiz', tone: 'person', at: 0.3},
  {id: 'p2', col: 0, row: 3, kind: 'PERSON', name: 'Priya Nair', tone: 'person', at: 0.4},
  {id: 'agent', col: 1, row: 1.5, kind: 'AI AGENT', name: 'Refund Desk', tone: 'agent', at: 0.15},
  {id: 'login', col: 2, row: 1.5, kind: 'LOGIN', name: 'refund-desk-login', tone: 'login', at: 0.5},
  {id: 'rOrders', col: 3, row: 0.5, kind: 'ROLE', name: 'Order Reader', tone: 'role', at: 0.7},
  {id: 'rPay', col: 3, row: 2.5, kind: 'ROLE', name: 'Payments Approver', tone: 'role', at: T.w('role'), reach: {at: T.w('role'), hiddenUntil: true}},
  {id: 'orders', col: 4, row: 0.5, kind: 'DATA', name: 'Orders', tone: 'data', at: 0.9},
  {id: 'pay', col: 4, row: 2.5, kind: 'DATA', name: 'Card payments', tone: 'data', at: 0.9, reach: {at: T.w('reaches')}, badge: 'Restricted'},
];

const Reach = ({t}: {t: number}) => {
  const T = useScene('s03');
  const p = sp(t, 0.0, SMOOTH);
  const drift = tw(t, 0.5, T.len, 0, 1, E.sine);
  const people = ['p0', 'p1', 'p2'];
  return (
    <div className="stage">
      <ProductPage x={80} y={80} w={1760} h={860} p={p} drift={drift} product="Tarnwell" crumb="Agents / Refund Desk / Reach" nav={[{label: 'Overview'}, {label: 'Agents', active: true}, {label: 'Changes'}, {label: 'Findings'}]}>
        <div className="abs nw" style={{left: 40, top: 28, fontSize: 34, fontWeight: 700}}>What Refund Desk can reach</div>
        <div className="abs" style={{left: 15, top: 70}}>
          <EntityGraph
            t={t}
            width={1480}
            height={700}
            colW={240}
            colX={[100, 360, 620, 880, 1140]}
            rowH={150}
            nodeH={100}
            top={50}
            nodes={graphNodes(T)}
            edges={[['p0', 'agent'], ['p1', 'agent'], ['p2', 'agent'], ['agent', 'login'], ['login', 'rOrders'], ['login', 'rPay'], ['rOrders', 'orders'], ['rPay', 'pay']]}
            litPaths={[['agent', 'login', 'rPay', 'pay']]}
            pulses={people.map((id, i) => ({at: T.w('Everyone') + i * 0.35, path: [id, 'agent', 'login', 'rPay', 'pay']}))}
            camera={[{at: T.voiceEnd - 0.2, dur: 1.2, scale: 1.12, cx: 740, cy: 360}]}
          />
        </div>
      </ProductPage>
      <SectionTag t={t} on={0.1}>Blast radius</SectionTag>
    </div>
  );
};

// ------------------------------------------------------------------ scene 4: same change, two answers
const Verdict = ({t}: {t: number}) => {
  const T = useScene('s04');
  return (
    <div className="stage">
      <VerdictCard
        t={t}
        on={0.0}
        heading="Same change. Two answers."
        left={{label: 'Cloud admin console', verdict: 'Role assigned', detail: 'Jordan Reyes gave refund-desk-login the role Payments Approver.', tone: 'neutral', at: Math.min(0.15, T.w('console'))}}
        right={{label: 'Tarnwell', verdict: 'Anyone in store chat can approve payments', detail: 'Three people reach Card payments through Refund Desk.', tone: 'bad', at: T.w('Tarnwell')}}
      />
    </div>
  );
};

// ------------------------------------------------------------------ scene 5: end card (no narration)
const End = ({t}: {t: number}) => (
  <EndCard t={t} on={0} product="Tarnwell" tagline="See what your AI agents can reach." lines={['People, agents, logins and data in one graph', 'Every change checked on every scan']} footnote="Companies, people and data shown are fictitious." />
);

export const EXAMPLE_SCENES: Record<string, SceneDef> = {
  s01: {Visual: Chat, caption: ['An AI agent that store staff message in team chat.', 0.6]},
  s02: {Visual: ({t}) => <Whip t={t} at={0} dur={0.55} id="w12" from={<Chat t={99} />} to={<Console t={t} />} />, caption: ["One new role on the agent's login.", 0.8]},
  s03: {Visual: Reach, caption: ['Everyone who messages Refund Desk borrows its login.', 0.8]},
  s04: {Visual: ({t}) => <Whip t={t} at={0} dur={0.55} id="w34" from={<Reach t={99} />} to={<Verdict t={t} />} />, caption: ['Two views of one change.', 0.8]},
  s05: {Visual: End},
};
