// Removes the test MySQL container once all tests have finished.
const { execFileSync } = require("child_process");
const { MYSQL_CONTAINER } = require("./config.cjs");

module.exports = () => {
  execFileSync("docker", ["rm", "-f", MYSQL_CONTAINER], { stdio: "ignore" });
};
