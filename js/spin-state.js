// Why the start button is off, in words. Pure, so the tests can walk every state: a greyed-out
// button must always come with a reason. Returns '' when the button is on.
export function spinReason({ spinning, pendingName, revealed, entries, left, tooMany, label, max }) {
  if (spinning) return 'Drawing now…';
  if (revealed) return 'This raffle is finished. Start a new one to draw again.';
  if (pendingName) return `Mark ${pendingName} as Claimed or No-show to keep drawing, or start a new raffle.`;
  if (!entries) return 'Add some names first, one per line.';
  if (!left) return 'Everyone on the list has been drawn. Start a new raffle to go again.';
  if (tooMany) return `${label} fits up to ${max} names. Use the Wheel or Slot Machine for longer lists.`;
  return '';
}
