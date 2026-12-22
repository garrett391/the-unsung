// The 'road' chapter. Moved whole from mission.js; what several chapters share is in helpers.js.
import { G } from '../../core/game.js';
import { playMusic } from '../../core/audio.js';
import { ui } from '../../ui/hud.js';
import { stage, TAP } from '../helpers.js';

// The years between, as cards, down to the day the waystation is raided.
// (Owner, 5 Dec 2026: the three small scenes the director's audit put here (a well, a trader's table, a bucket carried to the
// stable) were more confusing than the cards and gave the player an errand with no point. The cards are back as they were.)
stage('road', {
  async run(d) {
    G.cinematic = true;
    ui.cinematic(true);
    ui.fade(1, 0);
    G.player.controlEnabled = false;
    playMusic('well', { cross: 3, fade: 3 }); // (owner, Nov 2026) the yard's theme comes in with the road cards and runs on into the waystation
    // (Owner, Nov 2026: tell it better.) Two pages: what he found, then the years. Things that happened, not a summary of
    // them: the armour he sells explains the yard hand's clothes, and the caravans that stop coming are the war beginning. (Owner, Nov 2026) He comes to doubt it ever happened, and his hands forget the sword: what the waystation's lessons bring back. Drafts.
    await d.chronicle(
      'The road',
      [
        'At the first well he asked for news of the war. They laughed, and asked him which war.',
        'He asked again in the next town, and the next. Then he stopped asking.',
        'There is no place for a soldier of a war that never happened. He sold the armour a piece at a time, and the sword last.',
      ],
      TAP,
    );
    await d.chronicle(
      'The years',
      [
        "He mended walls. He dug wells. He loaded other men's carts, and moved on before anyone thought to ask his name.",
        'The realm had its peace, and never knew what it had been spared.',
        'In time even he began to doubt it. Nobody else remembered the war; perhaps there had been nothing to remember. The Door came to him only in dreams, and less often.',
        'His hands forgot the weight of a sword. He let them.',
        'Then, out past the last wells, the caravans began to come in late. Some did not come in at all.',
        '<em>A waystation on the caravan road.</em>',
      ],
      TAP,
    );
    ui.chronClose();
  },
});
