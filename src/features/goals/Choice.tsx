// "What do you want to win by?" stands here from the turn it opens until it is answered. One button, and nothing else that looks like one.
import { mayChoose } from '../../game/ambitions';
import type { GameSession } from '../../game/session';
import { Icon } from '../../ui/Icon';

/** The question is open: the turn has come, nothing is declared, and there is still a goal to choose. */
export const choiceIsOpen = (session: GameSession): boolean => !session.game.outcome && mayChoose(session);

export const CHOICE_TITLE = 'Choose what to win by';

/** The question as a row of its own, at the head of the goals or under whatever is more urgent on a phone. */
export const ChoiceRow: React.FC<{ onChoose(): void }> = ({ onChoose }) => (
  <div className="gt-choice">
    <Icon name="crown" size={22} />
    <strong>{CHOICE_TITLE}</strong>
    <button type="button" className="gt-choose" onClick={onChoose} aria-description="Three goals, one speech, no action point.">Choose</button>
  </div>
);
