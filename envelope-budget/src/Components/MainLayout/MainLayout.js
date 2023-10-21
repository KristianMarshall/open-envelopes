import { Outlet } from "react-router-dom";
import styles from "./MainLayout.module.css";
import Sidebar from "./Sidebar";
//import "./TempCss.css";

export default function MainLayout() {
  return (
    <div className={styles.main}>
      <Sidebar />
      <div id="detail">
        <Outlet />
      </div>
    </div>
  );
}
