import { useState, useEffect } from "react";
import { fetchWrapper } from "../../utils/api";

export default function Testing() {
  const [something, setSomething] = useState([]);

  useEffect(() => {
    fetchWrapper("api/users/?api-key=foo").then((response) => {
      setSomething(response);
    });
  }, []);

  return (
    <div className="App">
      <header className="App-header">
        <p>
          Edit <code>src/App.js</code> and save to reload.
        </p>
        <ul>
          {something.map((person) => (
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
