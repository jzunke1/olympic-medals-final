import { useEffect, useState, useRef } from "react";
import Country from "./components/Country";
import Login from "./components/Login";
import Logout from "./components/Logout";
import {
  Theme,
  Button,
  Flex,
  Heading,
  Badge,
  Container,
  Grid,
  Callout,
} from "@radix-ui/themes";
import {
  SunIcon,
  MoonIcon,
  ExclamationTriangleIcon,
  Cross2Icon,
  CheckCircledIcon,
} from "@radix-ui/react-icons";
import "@radix-ui/themes/styles.css";
import "./App.css";
import NewCountry from "./components/NewCountry";
import axios from "axios";
import { getUser } from "./Utils.js";
import { HubConnectionBuilder } from "@microsoft/signalr";
import * as Toast from "@radix-ui/react-toast";

function App() {
  const [appearance, setAppearance] = useState("dark");
  const [errorMessage, setErrorMessage] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef(0);
  const errorTimerRef = useRef(0);
  const successTimerRef = useRef(0);

  function showError(message) {
    setErrorMessage(message);
    clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => setErrorMessage(null), 5000);
  }
  function showSuccess(message) {
    setSuccessMessage(message);
    clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => setSuccessMessage(null), 5000);
  }
  function showToast(message) {
    setToastOpen(false);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(message);
      setToastOpen(true);
    }, 100);
  }
  // const apiEndpoint = "https://medalsapi.azurewebsites.net/api/country";
  const apiEndpoint = "https://medalsapijbz.azurewebsites.net/jwtapi/country";
  const hubEndpoint = "https://medalsapijbz.azurewebsites.net/medalsHub";
  const userEndpoint = "https://jbz-jws-swagger.azurewebsites.net/api/User/login";
  const [connection, setConnection] = useState(null);
  const [countries, setCountries] = useState([]);
  const [user, setUser] = useState({
    name: null,
    authenticated: false,
    canPost: false,
    canPatch: false,
    canDelete: false,
  });
  const medals = useRef([
    { id: 1, name: "gold", color: "#FFD700" },
    { id: 2, name: "silver", color: "#C0C0C0" },
    { id: 3, name: "bronze", color: "#CD7F32" },
  ]);
  const latestCountries = useRef(null);
  // latestCountries is a ref variable to countries (state)
  // this is needed to access state variable in useEffect w/o dependency
  latestCountries.current = countries;

  useEffect(() => {
    // initial data loaded here
    async function fetchCountries() {
      const { data: fetchedCountries } = await axios.get(apiEndpoint);
      // we need to save the original medal count values in state
      let newCountries = [];
      fetchedCountries.forEach((country) => {
        let newCountry = {
          id: country.id,
          name: country.name,
        };
        medals.current.forEach((medal) => {
          const count = country[medal.name];
          // page_value is what is displayed on the web page
          // saved_value is what is saved to the database
          newCountry[medal.name] = { page_value: count, saved_value: count };
        });
        newCountries.push(newCountry);
      });
      setCountries(newCountries);
    }
    fetchCountries();

    const encoded = localStorage.getItem("token");
    // check for existing token
    encoded && setUser(getUser(encoded));

    // signalR
    const newConnection = new HubConnectionBuilder()
      .withUrl(hubEndpoint)
      .withAutomaticReconnect()
      .build();

    setConnection(newConnection);
  }, []);

  useEffect(() => {
    if (connection) {
      connection
        .start()
        .then(() => {
          console.log("Connected!");

          connection.on("ReceiveAddMessage", (country) => {
            console.log(`Add: ${country.name}`);

            let newCountry = {
              id: country.id,
              name: country.name,
            };
            medals.current.forEach((medal) => {
              const count = country[medal.name];
              newCountry[medal.name] = {
                page_value: count,
                saved_value: count,
              };
            });
            // we need to use a reference to countries array here
            // since this useEffect has no dependeny on countries array - it is not in scope
            let mutableCountries = [...latestCountries.current];
            mutableCountries = mutableCountries.concat(newCountry);
            setCountries(mutableCountries);
          });

          connection.on("ReceiveDeleteMessage", (id) => {
            console.log(`Delete id: ${id}`);

            let mutableCountries = [...latestCountries.current];
            mutableCountries = mutableCountries.filter((c) => c.id !== id);
            setCountries(mutableCountries);
          });

          connection.on("ReceivePatchMessage", (country) => {
            console.log(`Patch: ${country.name}`);

            let updatedCountry = {
              id: country.id,
              name: country.name,
            };
            medals.current.forEach((medal) => {
              const count = country[medal.name];
              updatedCountry[medal.name] = {
                page_value: count,
                saved_value: count,
              };
            });
            let mutableCountries = [...latestCountries.current];
            const idx = mutableCountries.findIndex((c) => c.id === country.id);
            mutableCountries[idx] = updatedCountry;

            setCountries(mutableCountries);
          });
        })
        .catch((e) => console.log("Connection failed: ", e));
    }
    // useEffect is dependent on changes to connection
  }, [connection]);

  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current);
      clearTimeout(errorTimerRef.current);
      clearTimeout(successTimerRef.current);
    };
  }, []);

  function toggleAppearance() {
    setAppearance(appearance === "light" ? "dark" : "light");
  }
  async function handleAdd(name) {
    try {
      await axios.post(
        apiEndpoint,
        {
          name: name,
        },
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );
      showToast(`${name} added`);
    } catch (ex) {
      if (
        ex.response &&
        (ex.response.status === 401 || ex.response.status === 403)
      ) {
        showError("You are not authorized to complete this request");
      } else if (ex.response) {
        console.log(ex.response);
      } else {
        console.log("Request failed");
      }
    }
    console.log("ADD");
  }
  async function handleDelete(countryId) {
    const originalCountries = countries;
    const deletedCountry = countries.find((c) => c.id === countryId);
    setCountries(countries.filter((c) => c.id !== countryId));
    try {
      await axios.delete(`${apiEndpoint}/${countryId}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });
      showToast(`${deletedCountry?.name ?? "Country"} deleted`);
    } catch (ex) {
      if (ex.response && ex.response.status === 404) {
        // country already deleted
        console.log(
          "The record does not exist - it may have already been deleted"
        );
      } else {
        setCountries(originalCountries);
        if (
          ex.response &&
          (ex.response.status === 401 || ex.response.status === 403)
        ) {
          showError("You are not authorized to complete this request");
        } else if (ex.response) {
          console.log(ex.response);
        } else {
          console.log("Request failed");
        }
      }
    }
  }
  function handleIncrement(countryId, medalName) {
    handleUpdate(countryId, medalName, 1);
  }
  function handleDecrement(countryId, medalName) {
    handleUpdate(countryId, medalName, -1);
  }
  function handleUpdate(countryId, medalName, factor) {
    const idx = countries.findIndex((c) => c.id === countryId);
    const mutableCountries = [...countries];
    mutableCountries[idx][medalName].page_value += 1 * factor;
    setCountries(mutableCountries);
  }
  async function handleSave(countryId) {
    const originalCountries = countries;

    const idx = countries.findIndex((c) => c.id === countryId);
    const mutableCountries = [...countries];
    const country = mutableCountries[idx];
    let jsonPatch = [];
    medals.current.forEach((medal) => {
      if (country[medal.name].page_value !== country[medal.name].saved_value) {
        jsonPatch.push({
          op: "replace",
          path: medal.name,
          value: country[medal.name].page_value,
        });
        country[medal.name].saved_value = country[medal.name].page_value;
      }
    });
    console.log(
      `json patch for id: ${countryId}: ${JSON.stringify(jsonPatch)}`
    );
    // update state
    setCountries(mutableCountries);

    try {
      await axios.patch(`${apiEndpoint}/${countryId}`, jsonPatch, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });
      showToast(`${country.name} medals updated`);
    } catch (ex) {
      if (ex.response && ex.response.status === 404) {
        // country already deleted
        console.log(
          "The record does not exist - it may have already been deleted"
        );
      } else if (
        ex.response &&
        (ex.response.status === 401 || ex.response.status === 403)
      ) {
        showError("You are not authorized to complete this request");
        // to simplify, I am reloading the page to restore "saved" values
        window.location.reload(false);
      } else {
        showError("An error occurred while updating");
        setCountries(originalCountries);
      }
    }
  }
  function handleReset(countryId) {
    // to reset, make page value the same as the saved value
    const idx = countries.findIndex((c) => c.id === countryId);
    const mutableCountries = [...countries];
    const country = mutableCountries[idx];
    medals.current.forEach((medal) => {
      country[medal.name].page_value = country[medal.name].saved_value;
    });
    setCountries(mutableCountries);
  }
  async function handleLogin(username, password) {
    try {
      const resp = await axios.post(userEndpoint, {
        username: username,
        password: password,
      });
      const encoded = resp.data.token;
      localStorage.setItem("token", encoded);
      const loggedInUser = getUser(encoded);
      setUser(loggedInUser);
      showSuccess(`Login successful — Welcome, ${loggedInUser.name}!`);
    } catch (ex) {
      if (
        ex.response &&
        (ex.response.status === 401 || ex.response.status === 400)
      ) {
        showError("Login failed");
      } else if (ex.response) {
        console.log(ex.response);
      } else {
        console.log("Request failed");
      }
    }
  }
  function handleLogout() {
    localStorage.removeItem("token");
    setUser({
      name: null,
      authenticated: false,
      canPost: false,
      canPatch: false,
      canDelete: false,
    });
    showSuccess("You have been logged out successfully.");
  }
  function getAllMedalsTotal() {
    let sum = 0;
    // use medal count displayed in the web page for medal count totals
    medals.current.forEach((medal) => {
      sum += countries.reduce((a, b) => a + b[medal.name].page_value, 0);
    });
    return sum;
  }

  return (
    <Theme appearance={appearance}>
      <Toast.Provider swipeDirection="right">
      {errorMessage && (
        <Callout.Root
          color="red"
          variant="surface"
          style={{
            position: "fixed",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 300,
            minWidth: 320,
            maxWidth: 480,
            boxShadow: "var(--shadow-5)",
            backgroundColor: "var(--red-3)",
            backdropFilter: "none",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <Callout.Icon>
            <ExclamationTriangleIcon />
          </Callout.Icon>
          <Callout.Text style={{ flex: 1 }}>{errorMessage}</Callout.Text>
          <Button
            variant="ghost"
            size="1"
            color="red"
            onClick={() => setErrorMessage(null)}
            style={{ marginLeft: "auto", flexShrink: 0 }}
          >
            <Cross2Icon />
          </Button>
        </Callout.Root>
      )}
      {successMessage && (
        <Callout.Root
          color="green"
          variant="surface"
          style={{
            position: "fixed",
            top: 20,
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 300,
            minWidth: 320,
            maxWidth: 480,
            boxShadow: "var(--shadow-5)",
            backgroundColor: "var(--green-3)",
            backdropFilter: "none",
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <Callout.Icon>
            <CheckCircledIcon />
          </Callout.Icon>
          <Callout.Text style={{ flex: 1 }}>{successMessage}</Callout.Text>
          <Button
            variant="ghost"
            size="1"
            color="green"
            onClick={() => setSuccessMessage(null)}
            style={{ marginLeft: "auto", flexShrink: 0 }}
          >
            <Cross2Icon />
          </Button>
        </Callout.Root>
      )}
      <Button
        onClick={toggleAppearance}
        style={{ position: "fixed", bottom: 20, right: 20, zIndex: 100 }}
        variant="ghost"
      >
        {appearance === "dark" ? <MoonIcon /> : <SunIcon />}
      </Button>
      {user.authenticated ? (
        <Logout onLogout={handleLogout} />
      ) : (
        <Login onLogin={handleLogin} />
      )}
      <Flex p="2" pl="8" className="fixedHeader" justify="between">
        <Heading size="6">
          Olympic Medals
          <Badge variant="outline" ml="2">
            <Heading size="6">{getAllMedalsTotal()}</Heading>
          </Badge>
        </Heading>
        {user.canPost && <NewCountry onAdd={handleAdd} />}
      </Flex>
      <Container className="bg"></Container>
      <Grid pt="2" gap="2" className="grid-container">
        {countries
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((country) => (
            <Country
              key={country.id}
              country={country}
              medals={medals.current}
              canDelete={user.canDelete}
              canPatch={user.canPatch}
              onDelete={handleDelete}
              onSave={handleSave}
              onReset={handleReset}
              onIncrement={handleIncrement}
              onDecrement={handleDecrement}
            />
          ))}
      </Grid>
      <Toast.Root
        className="ToastRoot"
        open={toastOpen}
        onOpenChange={setToastOpen}
        duration={4000}
      >
        <Toast.Title className="ToastTitle">
          <CheckCircledIcon style={{ verticalAlign: "middle", marginRight: 6 }} />
          {toastMessage}
        </Toast.Title>
      </Toast.Root>
      <Toast.Viewport className="ToastViewport" />
      </Toast.Provider>
    </Theme>
  );
}

export default App;