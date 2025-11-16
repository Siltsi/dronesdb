import mysql from 'mysql2/promise';
import { fakerFI } from '@faker-js/faker';

const db = {
    host: 'localhost',
    user: 'drones',
    password: 'verygoodpass',
    database: 'drones'
};

function genUsers(n) {
    const users = [];

    for (let i = 0; i < n; i++) {
        const firstName = fakerFI.person.firstName();
        const lastName = fakerFI.person.lastName();
        const name = `${firstName} ${lastName}`;
        const username = fakerFI.internet.username({ firstName, lastName });
        const password = fakerFI.internet.password({ length: 15 });
        const token = fakerFI.string.uuid();

        users.push([name, username, password, token]);
    }

    return users;
}

function genDrones(n) {
    const drones = [];
    const brands = ['DJI', 'Orqa International', 'AeroVironment', 'PowerVision', 'Parrot', 'Autel Robotics', 'Skydio', 'Delair', 'Ehang', 'Freefly'];

    for (let i = 0; i < n; i++) {
        const brand = fakerFI.helpers.arrayElement(brands);
        const model = `${fakerFI.string.alpha({ length: 2, casing: 'upper' })}-${fakerFI.number.int({ min: 100, max: 999 })}`;
        const name = `${brand} ${model}`;
        const info = fakerFI.lorem.sentence(fakerFI.number.int({ min: 1, max: 3 }));

        drones.push([name, brand, model, info]);
    }

    return drones;
}

function genInUse(n, users, drones) {
    const inUse = [];

    const droneLastEnd = new Map();
    drones.forEach(id => droneLastEnd.set(id, null));
    const availableDrones = new Set(drones);

    for (let i = 0; i < n; i++) {
        if (availableDrones.size === 0) break;

        const userID = fakerFI.helpers.arrayElement(users);
        const droneID = fakerFI.helpers.arrayElement([...availableDrones])
        const lastEnd = droneLastEnd.get(droneID);
        const start = lastEnd
            ? fakerFI.date.between({ from: lastEnd, to: new Date() })
            : fakerFI.date.recent({ days: 30 });
        const active = fakerFI.datatype.boolean(0.2);
        const end = active ? null : fakerFI.date.between({ from: start, to: new Date() });
        if (active) {
            availableDrones.delete(droneID);
        } else {
            droneLastEnd.set(droneID, end);
        }

        inUse.push([userID, droneID, start, end]);
    }

    return inUse;
}

function genCaptures(n, inUse) {
    const captures = [];

    for (let i = 0; i < n; i++) {
        const { user_id, drone_id, start_datetime, end_datetime } = fakerFI.helpers.arrayElement(inUse);
        const start = start_datetime;
        const end = end_datetime || new Date();
        const datetime = fakerFI.date.between({ from: start, to: end });
        const capture = fakerFI.image.urlPicsumPhotos();
        const name = `Capture_${fakerFI.number.int({ min: 10000, max: 99999 })}`;
        const description = fakerFI.lorem.sentence(fakerFI.number.int({ min: 1, max: 3 }));
        const lat = fakerFI.location.latitude({ max: 70, min: 59 });
        const lon = fakerFI.location.longitude({ max: 31, min: 20 });

        captures.push([user_id, drone_id, capture, name, description, lat, lon, datetime]);
    }

    return captures;
}

console.log("Starting the data generator");

(async () => {
    let conn;

    try {
        console.log("Connecting to the db...");
        conn = await mysql.createConnection(db);
        console.log("Connection to db succesful");

        console.log("Generating data...");
        await conn.beginTransaction();

        await conn.query(
            `INSERT INTO users (name, username, password, token) VALUES ?`,
            [genUsers(20)]
        );

        await conn.query(
            `INSERT INTO drones (name, brand, model, info) VALUES ?`,
            [genDrones(20)]
        );

        const userIDs = (await conn.query("SELECT id FROM users"))[0].map(r => r.id);
        const droneIDs = (await conn.query("SELECT id FROM drones"))[0].map(r => r.id);

        await conn.query(
            `INSERT INTO in_use (user_id, drone_id, start_datetime, end_datetime) VALUES ?`,
            [genInUse(20, userIDs, droneIDs)]
        )

        const [inUse] = await conn.query(
            `SELECT user_id, drone_id, start_datetime, end_datetime FROM in_use`
        );

        await conn.query(
            `INSERT INTO captures (user_id, drone_id, capture, name, description, lat, lon, datetime) VALUES ?`,
            [genCaptures(20, inUse)]
        );

        await conn.commit();
        console.log("Generation done succesfully");

    } catch (err) {
        console.error("Error occurred, rolling back:", err);
        if (conn) await conn.rollback();
    } finally {
        if (conn) {
            console.log("Closing the connection...");
            await conn.end();
            console.log("Connection closed");
        }
    }
})();