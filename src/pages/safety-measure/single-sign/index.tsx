import Handling from '../handling';
import { Frame, useScene } from '../shared';
import { states } from './data';
export default function SingleSign() {
  const [scene, setScene] = useScene(states);
  return (
    <Frame page="P10" states={states} scene={scene} onScene={setScene}>
      <Handling key={scene} preview={{ page: 'P10', scene }} />
    </Frame>
  );
}
