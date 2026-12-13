import axios, { AxiosError } from 'axios';
import fs from "fs";
import path from "path";
import qs from "qs";
import { axiosTestRequest, getAxiosTestError, requestStatus } from './axiosTestError';
import { entry } from '../models/entry';
import { getDistance } from '../scripts/distance';
import { getTime } from '../scripts/time';
import { getSpeed } from '../scripts/speed';
import { getMaxSpeedSeverity } from '../scripts/maxSpeed';

const date = new Date();
const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const dirPath = path.resolve(__dirname, '../../dist/data/');
const filePath = path.resolve(dirPath, `data-${formattedDate}.json`);


async function callServer(timestamp = new Date().getTime(), query: string, expectStatus: number = 200, method: string = "HEAD", replaceETA: boolean = false,) {
  const url = new URL("http://localhost:80/write?");
  url.search = "?" + query;
  const params = new URLSearchParams(url.search);
  if (replaceETA) {
    const nowTimestamp = new Date().getTime(); // two days ago
    params.set("eta", timestamp.toString());
    params.set("timestamp", nowTimestamp.toString());
  } else {
    params.set("timestamp", timestamp.toString());
  }
  url.search = params.toString();


  let response;
  if (expectStatus == 200) {
    if (method == "GET") {
      response = await axiosTestRequest(axios.get(url.toString()));
    } else {
      response = await axiosTestRequest(axios.head(url.toString()));
    }
    expect(response.status).toBe(expectStatus);
  } else {
    try {
      await axios.head(url.toString());
    } catch (error) {
      const axiosError = error as AxiosError;
      if (axiosError.response) {
        expect(axiosError.response.status).toBe(expectStatus);
      } else {
        throw getAxiosTestError(error);
      }
    }
  }
}


function getData(filePath: string) {
  const data = fs.readFileSync(filePath);
  return JSON.parse(data.toString());
}

function isInRange(actual: string | number, expected: number, range: number) {
  return Math.abs(Number(actual) - expected) <= range;
}

async function verifiedRequest(url: string, token: string) {
  const response = await axiosTestRequest(axios({
    method: 'get',
    url: url,
    headers: {
      'Authorization': `Bearer ${token}`,
    }
  }));
  return response;
}

describe('/write', () => {
  // eslint-disable-next-line jest/expect-expect
  it('with all required parameters set it should succeed', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 200);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with all required and optional parameters set it should succeed', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&eta=0&eda=1000&batproc=75&key=test", 200);
  });

  // eslint-disable-next-line jest/expect-expect
  it('without key it sends 403', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0", 403);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with user length not equal to 2 it sends 422', async () => {
    await callServer(undefined, "user=x&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with lat not between -90 and 90 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=91.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with lon not between -180 and 180 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=181.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with timestamp to old sends 422', async () => {
    const timestamp = new Date().getTime() - 24 * 60 * 60 * 1000 * 2; // two days ago
    await callServer(timestamp, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 422);
  })

  // eslint-disable-next-line jest/expect-expect
  it('with hdop not between 0 and 300 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=301.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with hdop 300 it sends 200', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=300.0&altitude=5000.000&speed=150.000&heading=180.0&key=test", 200);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with altitude higher 10000 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=10001.000&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('altitude can be below 0 it sends 200', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=-99&speed=150.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with speed not between 0 and 300 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=301.000&heading=180.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with heading not between 0 and 360 it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=361.0&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eta not a number it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=361.0&eta=abc&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eda not a number it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=361.0&eta=abc&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eda to big it sends 422', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=361.0&eta=100000001&key=test", 422);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eda to old it sends 422', async () => {
    const timestamp = new Date().getTime() - 24 * 60 * 60 * 1000 * 2; // two days ago
    await callServer(timestamp, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&eda=R3Pl4C3&key=test", 422, undefined, true);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eta correct it sends 200', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&eta=R3Pl4C3&key=test", 200, undefined, true);
  });

  // eslint-disable-next-line jest/expect-expect
  it('eda & eta can be 0 it sends 200', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&eta=0&eda=0&key=test", 200, undefined);
  });

  // eslint-disable-next-line jest/expect-expect
  it('with eda correct it sends 200', async () => {
    await callServer(undefined, "user=xx&lat=45.000&lon=90.000&timestamp=R3Pl4C3&hdop=50.0&altitude=5000.000&speed=150.000&heading=180.0&eta=R3Pl4C3&eda=1000&key=test", 200, undefined, true);
  });

  // eslint-disable-next-line jest/expect-expect
  it.each([0, 100, 50.5])('with batproc %s it sends 200', async (batproc) => {
    await callServer(undefined, `user=xx&lat=45&lon=90&hdop=50&altitude=5000&speed=150&heading=180&batproc=${batproc}&key=test`, 200);
  });

  it.each(['-1', '101', 'abc', '50abc', '', ' '])('with invalid batproc %j it sends 422', async (batproc) => {
    const params = new URLSearchParams({ user: 'xx', lat: '45', lon: '90', timestamp: String(Date.now()), hdop: '50', altitude: '5000', speed: '150', heading: '180', batproc, key: 'test' });
    const response = await axios.head(`http://localhost:80/write?${params}`, { validateStatus: () => true });
    expect(response.status).toBe(422);
  });
});


describe("GET /write", () => {
  const date = new Date();
  const formattedDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;


  it('there should a file of the current date', async () => {
    await callServer(undefined, "user=xx&lat=52.51451&lon=13.35105&timestamp=R3Pl4C3&hdop=2.0&altitude=5000&speed=150.000&heading=180.0&key=test", 200, "GET");

    fs.access(filePath, fs.constants.F_OK, (err) => {
      expect(err).toBeFalsy();
    });
  });

  it('the file contains valid JSON', async () => {
    fs.readFile(filePath, 'utf8', (err, data) => {
      expect(err).toBeFalsy();
      try {
        JSON.parse(data);
      } catch (e) {
        expect(e).toBeFalsy();
      }
    });
  });

  it('after second call and the JSON entries length is 2', () => {
    return new Promise<void>(done => {
      setTimeout(async () => {
        await callServer(undefined, "user=xx&lat=52.51627&lon=13.37770&timestamp=R3Pl4C3&hdop=50&altitude=4000&speed=150.000&heading=180.0&key=test", 200, "GET");
        const jsonData = getData(filePath);
        const entry = jsonData.entries.at(-1)

        expect(jsonData.entries.length).toBe(2);
        expect(entry.index).toBe(1);

        done();
      }, 3500);
    })
  }, 7500);

  it('the time is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(entry.index).toBe(1);
    expect(entry.time.created).toBeGreaterThan(date.getTime());
    expect(entry.time.diff).toBeGreaterThan(3.5);
    expect(entry.time.diff).toBeLessThan(6.75);


    const germanDayPattern = "(Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag)";
    const dayOfMonthPattern = "(0?[1-9]|[12][0-9]|3[01])";
    const germanMonthPattern = "(Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)";
    const yearPattern = "(\\d{4})";
    const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]";
    const pattern = new RegExp(`^${germanDayPattern}, ${dayOfMonthPattern}. ${germanMonthPattern} ${yearPattern} um ${timePattern}$`);
    const string = entry.time.createdString;
    expect(pattern.test(string)).toBeTruthy();

  });

  it('the distance is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(entry.distance.horizontal).toBeCloseTo(1813.926);
    expect(entry.distance.vertical).toBe(-1000);
    expect(entry.distance.total).toBeCloseTo(2071.311);
  });

  it('the angle is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(entry.angle).toBeCloseTo(83.795775);
  });

  it('the speed is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(isInRange(entry.speed.horizontal, 414.42, 146)).toBe(true);
    expect(isInRange(entry.speed.vertical, -228.57, 81)).toBe(true);
    expect(isInRange(entry.speed.total, 473, 167)).toBe(true);
  });

  it('the heading is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(entry.heading).toBe(180);
  })

  it('the altitude is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-1)

    expect(entry.altitude).toBe(4000);
  })

  it('the address is correct', () => {
    const jsonData = getData(filePath);
    const entry = jsonData.entries.at(-2);
    expect(typeof entry.address).toBe("string");
    expect(entry.address.toLowerCase()).toContain("berlin");
  })


  it('check ignore', async () => {
    let jsonData = getData(filePath);
    let entry = jsonData.entries.at(-1);
    let firstEntry = jsonData.entries[0];
    let previousEntry = null;

    expect(entry.ignore).toBe(false); // current one to be false always

    await callServer(undefined, "user=xx&lat=52.51627&lon=13.37770&timestamp=R3Pl4C3&hdop=50&altitude=2&speed=150.000&heading=180.0&key=test", 200, "GET");

    jsonData = getData(filePath);
    entry = jsonData.entries.at(-1);
    previousEntry = jsonData.entries.at(-2);
    firstEntry = jsonData.entries[0];

    expect(entry.ignore).toBe(false); // current one to be false always
    expect(previousEntry.ignore).toBe(true); // now since there is 3 entries the previous can be ignored
  });
});

describe('ignores middle entry if 3 close together', () => {
  /*
    Three entries clustered within ~10 m of each other at lat=50, lon=8.
    Expected: the middle is flagged ignore=true once the third arrives.
  */

  it('marks the middle of the three as ignored', async() => {

    const base = "user=CL&lon=8.000&hdop=2&altitude=10&speed=5&heading=180.0&timestamp=R3Pl4C3&key=test";
    await callServer(undefined, `${base}&lat=50.00000`, 200, "GET");
    await callServer(undefined, `${base}&lat=50.00009`, 200, "GET");
    await callServer(undefined, `${base}&lat=50.00018`, 200, "GET");

    const jsonData = getData(filePath);
    const last = jsonData.entries.at(-1);
    const middle = jsonData.entries.at(-2);
    const first = jsonData.entries.at(-3);

    expect(last.ignore).toBe(false);   // newest is always shown
    expect(middle.ignore).toBe(true);  // middle of the cluster is dropped
    expect(first.ignore).toBe(false);  // first of the cluster stays
  });
});

describe('Overlapping writes', () => {
  test('appends one concurrent write or both in request order', async () => {
    const beforeLength = getData(filePath).entries.length;
    const query = 'user=xx&hdop=2&speed=3&heading=3&key=test';
    await Promise.all([
      callServer(undefined, `${query}&lat=52.50960&lon=13.27457&altitude=3`, 200, 'GET'),
      callServer(undefined, `${query}&lat=52.51625&lon=13.37661&altitude=4`, 200, 'GET'),
    ]);

    const { entries }: Models.IEntries = getData(filePath);
    const added = entries.length - beforeLength;
    if (added === 2) {
      // Both writes appended: check their order and consecutive indices.
      expect(entries.at(-2)).toMatchObject({ index: beforeLength, altitude: 3 });
      expect(entries.at(-1)).toMatchObject({ index: beforeLength + 1, altitude: 4 });
    } else {
      // One write was dropped: the other must occupy the next index.
      expect(added).toBe(1);
      expect(entries.at(-1)?.index).toBe(beforeLength);
    }
  }, 8000);
});


describe('read/ignore', () => {
  const testData = {
    user: "TEST",
    password: "test",
    csrfToken: "",
    token: ""
  }

  it('get csrfToken', async () => {
    const response = await axiosTestRequest(axios({
      method: "post",
      url: "http://localhost/login/csrf",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-requested-with": "XMLHttpRequest"
      }
    }));

    testData.csrfToken = response.data;
    expect(testData.csrfToken).toBeTruthy();
  });

  it('test user can login', async () => {
    const response = await axiosTestRequest(axios.post('http://localhost:80/login', qs.stringify({
      user: testData.user,
      password: testData.password,
      csrfToken: testData.csrfToken,
    })));
    expect(response.status).toBe(200);
    testData.token = response.data.token;
  }, 15000);

  // Validation tests

  test('401 without auth', async () => {
    const response = await requestStatus("http://localhost:80/read/ignore?index=0");
    expect(response.status).toBe(401);
  });

  test('400 with missing index', async () => {
    const response = await requestStatus("http://localhost:80/read/ignore", testData.token);
    expect(response.status).toBe(400);
  });

  test('400 with non-integer index', async () => {
    const response = await requestStatus("http://localhost:80/read/ignore?index=abc", testData.token);
    expect(response.status).toBe(400);
  });

  test('400 with index out of range', async () => {
    const response = await requestStatus("http://localhost:80/read/ignore?index=1000", testData.token);
    expect(response.status).toBe(400);
  });

  test('400 with invalid direction', async () => {
    const response = await requestStatus("http://localhost:80/read/ignore?index=0&direction=sideways", testData.token);
    expect(response.status).toBe(400);
  });

  // Valid requests

  test('200 with valid index (self)', async () => {
    const response = await verifiedRequest("http://localhost:80/read/ignore?index=0", testData.token);
    expect(response.status).toBe(200);
    expect(response.data.entries).toBeDefined();
    expect(Array.isArray(response.data.entries)).toBe(true);
  });

  test('200 with direction=before', async () => {
    const response = await verifiedRequest("http://localhost:80/read/ignore?index=1&direction=before", testData.token);
    expect(response.status).toBe(200);
    expect(Array.isArray(response.data.entries)).toBe(true);
  });

  test('200 with direction=after', async () => {
    const response = await verifiedRequest("http://localhost:80/read/ignore?index=0&direction=after", testData.token);
    expect(response.status).toBe(200);
    expect(Array.isArray(response.data.entries)).toBe(true);
  });

  // Functional tests

  test('self: targeted entry has ignore true, others unchanged', async () => {
    const readResponse = await verifiedRequest("http://localhost:80/read?index=0", testData.token);
    const entries = readResponse.data.entries;
    const targetIndex = entries.findIndex((e: Models.IEntry) => !e.ignore);

    const response = await verifiedRequest(`http://localhost:80/read/ignore?index=${targetIndex}`, testData.token);
    const result = response.data.entries;

    expect(result[targetIndex].ignore).toBe(true);

    for (const e of result) {
      if (e.index !== targetIndex) {
        expect(e.ignore).toBe(entries[e.index].ignore);
      }
    }
  });

  test('before: all entries before index have ignore true', async () => {
    const readResponse = await verifiedRequest("http://localhost:80/read?index=0", testData.token);
    const entries = readResponse.data.entries;

    // Find a non-auto-ignored entry that is not the first
    let targetIndex = -1;
    for (let i = 1; i < entries.length; i++) {
      if (!entries[i].ignore) { targetIndex = i; break; }
    }
    expect(targetIndex).toBeGreaterThan(0);

    const response = await verifiedRequest(`http://localhost:80/read/ignore?index=${targetIndex}&direction=before`, testData.token);
    const result = response.data.entries;

    for (const e of result) {
      if (e.index < targetIndex) {
        expect(e.ignore).toBe(true);
      }
    }
    // The targeted entry itself should keep its original ignore value
    expect(result[targetIndex].ignore).toBe(entries[targetIndex].ignore);
  });

  test('after: all entries after index have ignore true', async () => {
    const readResponse = await verifiedRequest("http://localhost:80/read?index=0", testData.token);
    const entries = readResponse.data.entries;

    const response = await verifiedRequest("http://localhost:80/read/ignore?index=0&direction=after", testData.token);
    const result = response.data.entries;

    for (const e of result) {
      if (e.index > 0) {
        expect(e.ignore).toBe(true);
      }
    }
    expect(result[0].ignore).toBe(entries[0].ignore);
  });

  test('recalculation: first non-ignored entry has no diff when predecessor is removed', async () => {
    const readResponse = await verifiedRequest("http://localhost:80/read?index=0", testData.token);
    const entries = readResponse.data.entries;

    // Find the first two non-ignored entries
    const nonIgnored = entries.filter((e: Models.IEntry) => !e.ignore);
    if (nonIgnored.length < 2) return;

    const firstIndex = nonIgnored[0].index;
    const secondIndex = nonIgnored[1].index;
    const originalSecond = entries[secondIndex];

    // Ignore the first non-ignored entry — the second becomes the new first
    const response = await verifiedRequest(`http://localhost:80/read/ignore?index=${firstIndex}`, testData.token);
    const result = response.data.entries;

    const newFirst = result[secondIndex];
    expect(newFirst.ignore).toBe(false);
    // As the new first non-ignored entry, diff should be undefined
    expect(newFirst.time.diff).toBeUndefined();
    // Write-time fields should be preserved
    expect(newFirst.time.created).toBe(originalSecond.time.created);
    expect(newFirst.time.recieved).toBe(originalSecond.time.recieved);
    expect(newFirst.time.createdString).toBe(originalSecond.time.createdString);
    // Angle should be undefined for the first entry
    expect(newFirst.angle).toBeUndefined();
    // Distance should be zeroed
    expect(newFirst.distance.horizontal).toBe(0);
    expect(newFirst.distance.vertical).toBe(0);
    expect(newFirst.distance.total).toBe(0);
  });

  test('recalculation: diff changes when neighbor changes due to self ignore', async () => {
    const readResponse = await verifiedRequest("http://localhost:80/read?index=0", testData.token);
    const entries = readResponse.data.entries;

    const nonIgnored = entries.filter((e: Models.IEntry) => !e.ignore);
    if (nonIgnored.length < 3) return;

    // Ignore the middle one — the third entry's neighbor changes from middle to first
    const middleIndex = nonIgnored[1].index;
    const thirdIndex = nonIgnored[2].index;
    const originalThird = entries[thirdIndex];

    const response = await verifiedRequest(`http://localhost:80/read/ignore?index=${middleIndex}`, testData.token);
    const result = response.data.entries;

    const updated = result[thirdIndex];
    expect(updated.ignore).toBe(false);
    // diff should be recalculated (now spans over the ignored entry, so it should be larger)
    expect(updated.time.diff).toBeGreaterThan(originalThird.time.diff);
    // Write-time fields should be preserved
    expect(updated.time.created).toBe(originalThird.time.created);
    expect(updated.time.recieved).toBe(originalThird.time.recieved);
  });

  test('no file mutation: original file unchanged after ignore call', async () => {
    const beforeData = getData(filePath);

    await verifiedRequest("http://localhost:80/read/ignore?index=0", testData.token);

    const afterData = getData(filePath);
    expect(JSON.stringify(afterData)).toBe(JSON.stringify(beforeData));
  });
});


describe('entry.recalculate: maxSpeed severity happy path', () => {
  /*
    A true end-to-end /write -> Nominatim -> /read/ignore test can't reliably assert on a real
    maxSpeed limit: getAddressData() hits the live OpenStreetMap Nominatim API and throttles
    requests to 1 per 4s (see src/scripts/getAddressData.ts), so the returned legal speed limit
    for any given coordinate can't be pinned down.
    Instead this exercises entry.recalculate() directly -- the same function used by the
    /read/ignore route -- against entries carrying a preset speed.maxSpeed limit, to verify the
    severity is correctly recomputed (not dropped or left stale) once a neighbor is marked ignored
    and the entry's derived total speed changes as a result.
  */
  const makeEntry = (overrides: Partial<Models.IEntry>): Models.IEntry => ({
    altitude: 0,
    hdop: 2,
    heading: 0,
    index: 0,
    lat: 0,
    lon: 0,
    user: "TE",
    ignore: false,
    eta: 0,
    eda: 0,
    time: { created: 0, recieved: 0, uploadDuration: 0, createdString: "" },
    angle: 0,
    distance: { horizontal: 0, vertical: 0, total: 0 },
    speed: { gps: 0, horizontal: 0, vertical: 0, total: 0 },
    address: "",
    ...overrides,
  });

  it('recomputes maxSpeed severity for the new neighbor after a middle entry is ignored', () => {
    const limit = 80; // km/h

    const first = makeEntry({
      index: 0,
      lat: 52.00000,
      lon: 13.00000,
      time: { created: 0, recieved: 0, uploadDuration: 0, createdString: "" },
    });

    const middle = makeEntry({
      index: 1,
      lat: 52.02200,
      lon: 13.00000,
      time: { created: 15000, recieved: 0, uploadDuration: 0, createdString: "" },
      speed: { gps: 5, horizontal: 0, vertical: 0, total: 0 },
    });

    const last = makeEntry({
      index: 2,
      lat: 52.02246,
      lon: 13.00000,
      time: { created: 30000, recieved: 0, uploadDuration: 0, createdString: "" },
      speed: {
        gps: 20, // moderate own gps speed, comfortably under the limit on its own
        horizontal: 0,
        vertical: 0,
        total: 0,
      },
    });

    last.time = getTime(last.time.created, middle, last.time);
    last.distance = getDistance(last, middle);
    last.speed = getSpeed(last.speed.gps, last);
    last.speed.maxSpeed = getMaxSpeedSeverity(last, limit);
    expect(last.speed.maxSpeed).toEqual({ value: limit, warning: false, alert: false });

    const entries = [first, middle, last];
    const original = structuredClone(entries);

    // Ignore the middle entry -> `last`'s neighbor changes from `middle` to `first`,
    // a much longer hop over twice the elapsed time, driving its derived total speed up.
    const result = entry.recalculate(entries, 1);

    expect(result[1].ignore).toBe(true);
    expect(result[0].ignore).toBe(false);
    expect(result[2].ignore).toBe(false);

    // Independently compute the expected severity using the same pure helpers recalculate()
    // uses internally (each already covered by their own unit tests), applied to the new
    // first->last hop, to verify entry.ts's wiring recomputes (rather than drops/carries over) it.
    const expectedDistance = getDistance(last, first);
    const expectedTime = getTime(last.time.created, first, last.time);
    const expectedSpeed = getSpeed(last.speed.gps, { ...last, time: expectedTime, distance: expectedDistance });
    const expectedMaxSpeed = getMaxSpeedSeverity({ speed: expectedSpeed, hdop: last.hdop }, limit);

    // Sanity check that this scenario is meaningful: the recomputed severity should indeed
    // have flipped from the derived "false/false" to "true/true", proving recalculation happened.
    expect(expectedMaxSpeed.warning).toBe(true);
    expect(expectedMaxSpeed.alert).toBe(true);

    expect(result[2].speed.maxSpeed).toEqual(expectedMaxSpeed);
    expect(entries).toEqual(original);
  });

  it('preserves and recomputes legacy numeric maxSpeed when a neighbor is ignored', () => {
    // Entries written before this feature persist speed.maxSpeed as a plain number.
    // Simulate that on-disk shape surviving into a recalculate() pass (e.g. an entry
    // whose neighbor gets ignored before it's ever rewritten by create()).
    const legacyLimit = 50;

    const first = makeEntry({ index: 0, lat: 52.00000, lon: 13.00000 });

    const middle = makeEntry({
      index: 1,
      lat: 52.01000,
      lon: 13.00000,
      time: { created: 15000, recieved: 0, uploadDuration: 0, createdString: "" },
      speed: { gps: 5, horizontal: 0, vertical: 0, total: 0 },
    });

    const last = makeEntry({
      index: 2,
      lat: 52.02246,
      lon: 13.00000,
      time: { created: 30000, recieved: 0, uploadDuration: 0, createdString: "" },
      speed: {
        gps: 20,
        horizontal: 0,
        vertical: 0,
        total: 0,
        maxSpeed: legacyLimit as unknown as Models.IMaxSpeed, // pre-migration on-disk shape
      },
    });

    const result = entry.recalculate([first, middle, last], 1);

    expect(result[2].speed.maxSpeed).toEqual({ value: legacyLimit, warning: true, alert: true });
    expect(last.speed.maxSpeed).toBe(legacyLimit);
  });
});

describe('entry limit', () => {
  test('preserves or replaces the last entry without exceeding 1000', async () => {
    const jsonData: Models.IEntries = getData(filePath);
    const lastEntry = jsonData.entries.at(-1);
    expect(lastEntry).toBeDefined();

    // Fill the file with distinguishable copies of the latest entry.
    const seed = { ...lastEntry!, lat: 52.51625, lon: 13.37661, hdop: 4, ignore: false };
    while (jsonData.entries.length < 1000) {
      const index = jsonData.entries.length;
      jsonData.entries.push({ ...seed, index, altitude: index });
    }
    const lastIndex = jsonData.entries.length - 1;
    const seededLastEntry = { ...seed, index: lastIndex, altitude: lastIndex };
    jsonData.entries[lastIndex] = seededLastEntry;
    fs.writeFileSync(filePath, JSON.stringify(jsonData, undefined, 2));

    // At the limit, a less accurate fix must leave the latest entry in place.
    await callServer(undefined, 'user=xx&lat=50&lon=13&hdop=20&altitude=9998&speed=88.888&heading=180&key=test', 200, 'GET');
    const preserved: Models.IEntries = getData(filePath);
    expect(preserved.entries).toHaveLength(1000);
    expect(preserved.entries.at(-1)).toEqual(seededLastEntry);

    // A sufficiently accurate fix replaces the last entry.
    const timestamp = Date.now();
    await callServer(timestamp, 'user=xx&lat=49&lon=13&hdop=2&altitude=9999&speed=88.888&heading=180&key=test', 200, 'GET');
    const replaced: Models.IEntries = getData(filePath);
    expect(replaced.entries).toHaveLength(1000);
    expect(replaced.entries.at(-1)).toMatchObject({
      index: 999, lat: 49, lon: 13, hdop: 2, altitude: 9999, ignore: false,
      time: { created: timestamp },
    });
  }, 15000);
});


describe('read and login', () => {
  let token = "";
  const testData = {
    user: "TEST",
    password: "test",
    csrfToken: ""
  }

  it('get csrfToken', async () => {
    let response = { data: "" };
    try {
      response = await axiosTestRequest(axios({
        method: "post",
        url: "http://localhost/login/csrf",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-requested-with": "XMLHttpRequest"
        }
      }))
    } catch (error) {
      throw getAxiosTestError(error);
    }

    testData.csrfToken = response.data;
    expect(testData.csrfToken).toBeTruthy();
  })

  test(`redirect without logged in`, async () => {
    const response = await requestStatus("http://localhost:80/read/");
    expect(response.status).toBe(401);
  });

  it('test user can login', async () => {
    const response = await axiosTestRequest(axios.post('http://localhost:80/login', qs.stringify(testData)));

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toEqual(expect.stringContaining('application/json'));
    expect(response).toHaveProperty('data.token');
    expect(response.data.token).not.toBeNull();
    token = response.data.token;
  }, 15000)

  test('wrong token get error', async () => {
    const response = await requestStatus("http://localhost:80/read?index=0", "justWrongValue");
    expect([401, 403]).toContain(response.status);
  });

  test('verified request returns json', async () => {
    const response = await verifiedRequest("http://localhost:80/read?index=0", token);
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toEqual(expect.stringContaining('application/json'));
  });

  test(`index parameter to long`, async () => {
    const response = await requestStatus("http://localhost:80/read?index=1234", token);
    expect(response.status).toBe(400);
  });

  test(`index parameter to be a number`, async () => {
    const response = await requestStatus("http://localhost:80/read?index=a9", token);
    expect(response.status).toBe(400);
  });

  test(`index parameter reduces length of json`, async () => {
    const allEntriesResponse = await verifiedRequest("http://localhost:80/read?index=0", token);
    const lastEntryIndex = allEntriesResponse.data.entries.at(-1).index;
    const response = await verifiedRequest(`http://localhost:80/read?index=${lastEntryIndex}`, token);
    expect(response.status).toBe(200);
    expect(response.data.entries.length).toBe(1);
  });


  test(`unable to get maptoken without logged in`, async () => {
    const response = await requestStatus("http://localhost:80/read/maptoken");
    expect(response.status).toBe(401);
  });

  test(`get maptoken with login`, async () => {
    const response = await verifiedRequest("http://localhost:80/read/maptoken", token);
    expect(response.status).toBe(200);
    expect(response.data).toBeTruthy();
    expect(response.data.token).toBeTruthy();
    expect(typeof response.data.token).toBe('string');
  });

  test(`unable to get traffictoken without logged in`, async () => {
    const response = await requestStatus("http://localhost:80/read/traffictoken");
    expect(response.status).toBe(401);
  });

  test(`get traffictoken with login`, async () => {
    const response = await verifiedRequest("http://localhost:80/read/traffictoken", token);
    expect(response.status).toBe(200);
    expect(response.data).toBeTruthy();
    expect(response.data.token).toBeTruthy();
    expect(typeof response.data.token).toBe('string');
  });
});

