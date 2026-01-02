require("dotenv").config();
const express = require("express");
const multer = require('multer');
const multerS3 = require('multer-s3');
const fs = require("fs");
const path = require("path");
const { S3Client, ListObjectsV2Command, GetObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const app = express();
const port = 3000;


// Settings
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credential: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

// 2. Configurar Multer para usar S3
const upload = multer({
    storage: multerS3({
        s3: s3Client,
        bucket: process.env.S3_BUCKET_NAME,
        metadata: function (req, file, cb) {
            cb(null, { fieldName: file.fieldname });
        },
        key: function (req, file, cb) {
            // El nombre con el que se guardará en S3
            // Usamos Date.now() para que el nombre sea único
            cb(null, `uploads/${Date.now()}_${file.originalname}`);
        }
    })
});

app.use(express.static(path.join(__dirname, "client")))

// Endpoints
app.get("/", (req, res) => {
    res.send("Holaaa");
})

let img = null;
app.get("/list-files", async (req, res) => {
    try {
        const command = new ListObjectsV2Command({
            Bucket: process.env.S3_BUCKET_NAME
        });

        const response = await s3Client.send(command);
        
        // Verificamos si hay archivos en el bucket
        if (!response.Contents || response.Contents.length === 0) {
            return res.status(404).json({ message: "No hay archivos" });
        }

        // FILTRO: 
        // 1. Que no termine en "/" (así evitamos las carpetas)
        // 2. Que termine en extensiones de imagen comunes
        const imageFiles = response.Contents.filter(item => {
            const key = item.Key.toLowerCase();
            return !key.endsWith('/') && 
                (key.endsWith('.png') || key.endsWith('.jpg') || key.endsWith('.jpeg') || key.endsWith('.svg'));
        });

        if (imageFiles.length > 0) {
            // Guardamos la Key COMPLETA (incluyendo la ruta de la carpeta si la tiene)
            img = imageFiles[0].Key; 
            
            console.log("Imagen encontrada y filtrada:", img);
            res.json({ 
                mensaje: "Imagen lista", 
                archivoSeleccionado: img,
                todosLosArchivos: imageFiles.map(f => f.Key) 
            });
        } else {
            res.status(404).json({ mensaje: "No se encontraron imágenes en el bucket" });
        }

    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Error al conectar con S3" });
    }
});

app.get('/ver-mi-imagen', async (req, res) => {
    try {
        const command = new GetObjectCommand({
            Bucket: process.env.S3_BUCKET_NAME,
            Key: img, // El nombre exacto que tiene en S3
        });

        // La URL expirará en 3600 segundos (1 hora)
        const url = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

        // Puedes enviar la URL al frontend para usarla en un <img src="...">
        res.json({ url: url });
    } catch (error) {
        res.status(500).send("Error generando la URL");
    }
});

app.get("/all-images", async (req, res) => {
    try {
        // 1. Listar los objetos del bucket
        const listCommand = new ListObjectsV2Command({
            Bucket: process.env.S3_BUCKET_NAME
        });
        const response = await s3Client.send(listCommand);

        if (!response.Contents) {
            return res.json([]);
        }

        // 2. Filtrar solo imágenes (evitar carpetas y archivos raros)
        const imageFiles = response.Contents.filter(item => {
            const key = item.Key.toLowerCase();
            return !key.endsWith('/') && 
                (key.endsWith('.png') || key.endsWith('.jpg') || key.endsWith('.jpeg') || key.endsWith('.svg'));
        });

        // 3. Generar una URL firmada para CADA imagen
        const urlsPromesas = imageFiles.map(async (file) => {
            const getCommand = new GetObjectCommand({
                Bucket: process.env.S3_BUCKET_NAME,
                Key: file.Key
            });
            
            // Generamos la URL (expira en 1 hora)
            const url = await getSignedUrl(s3Client, getCommand, { expiresIn: 3600 });
            
            return {
                nombre: file.Key,
                url: url
            };
        });

        // Esperamos a que todas las URLs se generen
        const listaImagenes = await Promise.all(urlsPromesas);

        // 4. Enviamos el arreglo al frontend
        res.json(listaImagenes);

    } catch (error) {
        console.error("Error:", error);
        res.status(500).json({ error: "Error al obtener las imágenes" });
    }
});

// 'image' es el nombre del campo que enviará el frontend
app.post('/upload', upload.single('img_id'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('No se subió ningún archivo.');
    }

    res.json({
        message: "¡Archivo subido con éxito!",
        url: req.file.location // Esta es la URL pública/directa en S3
    });
});

app.delete("/delete_img", async (req, res) => {
	// Recibimos la key por la url
	const { key } = req.query;
	
	if(!key){
		return;
		res.status(400).json({ error: "Se requiere la key del archivo" });
	}

	try{
		const command = new DeleteObjectCommand({
			Bucket: process.env.S3_BUCKET_NAME,
			Key: key
		});
		await s3Client.send(command);

		res.json({ messge: `Archivo ${key} eliminado correctamente` });
	}catch (err){
		console.error("Error al eliminar: ", err);
		res.status(500).json({ error: "No se pudo eliminar el archivo de s3" });
	}
});

app.get("/inicio", (req, res) => {
    const inicio = fs.readFileSync("./client/inicio.html", "utf-8");
    res.send(inicio);
})

app.listen(port, () => {
    console.log(`Servidor corriendo en http://localhost:${port}`);
});
