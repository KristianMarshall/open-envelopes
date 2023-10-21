import logo from "./logo.svg";
import "./App.css";
import { useState, useEffect } from "react";
import { fetchWrapper } from "./utils/api";
import Sidebar from "./Components/Sidebar";

function App() {
  const [something, setSomething] = useState([]);

  useEffect(() => {
    console.log("does this happen more then once");
    fetchWrapper("api/users/?api-key=foo").then((response) => {
      setSomething(response);
    });
  }, []);

  return (
    <div className="App">
      <header className="App-header">
        <img src={logo} className="App-logo" alt="logo" />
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
      <Sidebar />
    </div>
  );
}

export default App;
