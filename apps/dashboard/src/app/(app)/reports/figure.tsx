export const Figure = ({ name, value }: { name: string; value: string }) => (
  <div className="card">
    <div className="mute">{name}</div>
    <div className="figure n">{value}</div>
  </div>
);
