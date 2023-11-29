// import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";

// export async function loader() {
//   const testing = await fetchWrapper("api/users/?api-key=foo");
//   return { testing };
// }

export default function Testing() {
  const { testing } = useLoaderData();

  return (
    <div className="App">
      <header className="App-header">
        <p>
          Edit <code>src/App.js</code> and save to reload.
        </p>
        <ul>
          {testing.map((person) => (
            <li key={person.name}>{person.name}</li>
          ))}
        </ul>
        <a
          className="App-link"
          href="https://reactjs.org"
          target="_blank"
          rel="noopener noreferrer"
        >
          Learn React
        </a>
      </header>
    </div>
  );
}
