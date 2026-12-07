export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], ...(words.length > 1 ? words.slice(-1) : [])].map((word) => Array.from(word)[0]).join('');
  return (
    <span aria-hidden="true" className={'avatar tone-' + (name.length % 4)}>
      {initials}
    </span>
  );
}
