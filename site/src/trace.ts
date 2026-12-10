import { parseTrace } from './n3.ts';

export const agents = [
	{ id: 'bench', name: 'Bench', role: 'Lead', mark: 'B', x: -51, y: -105 },
	{ id: 'fold', name: 'Fold', role: 'Pattern worker', mark: 'F', x: 91, y: -20 },
	{ id: 'gauge', name: 'Gauge', role: 'Fit reviewer', mark: 'G', x: 30, y: 111 },
	{ id: 'spool', name: 'Spool', role: 'Materials peer', mark: 'S', x: -104, y: 14 },
] as const;

const events = [
	{
		envelope: { id: '01', sender: 'bench', receiver: 'fold', timestamp: '2042-06-07T09:10:00Z' },
		wire: `N3 LV
a draft
o paper lantern pattern
d make a dry-fit template
c keep the original pattern unchanged
p may mark the paper copy only
f pattern@2
n Fold`,
	},
	{
		envelope: { id: '02', sender: 'fold', receiver: 'gauge', timestamp: '2042-06-07T09:14:00Z' },
		wire: `N3 PC
a compare
o paper lantern seam
d check the claimed overlap
c do not glue or trim the template
p may inspect the dry fit only
f template@1
i if the seam slips, report the gap`,
	},
	{
		envelope: { id: '03', sender: 'gauge', receiver: 'bench', timestamp: '2042-06-07T09:18:00Z' },
		wire: `N3 RV
a report
o paper lantern seam
d dry fit holds at the witness marks
c result applies to the paper copy only
p no approval to glue
f fit-note@1
w Both witness marks stayed aligned.`,
	},
	{
		envelope: { id: '04', sender: 'spool', receiver: 'bench', timestamp: '2042-06-07T09:21:00Z' },
		wire: `N3 XM
a pause
o lantern hanging loop
d request the missing cord rating
c keep the lantern on the bench
p may ask the lead only
i resume only when the rating is confirmed
x Bench to supply the rating
n Bench`,
	},
] as const;

export const handoffs = parseTrace(agents.map(({ id }) => id), events);
export const agentName = (id: string) => agents.find((agent) => agent.id === id)!.name;
export const eventTitle = ({ sender, receiver }: (typeof handoffs)[number]['envelope']) =>
	`${agentName(sender)} → ${agentName(receiver)}`;
export const eventTime = (timestamp: string) => `${timestamp.slice(11, 16)} UTC`;

export type Selection = { eventId: string; agentId?: string };

export function firstHandoff(agentId: string) {
	return handoffs.find(({ envelope }) => envelope.sender === agentId)
		?? handoffs.find(({ envelope }) => envelope.receiver === agentId)!;
}
