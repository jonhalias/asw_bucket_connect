const getImages = async() => {
    const div_imgs = document.getElementById("imagenes");

    try { 
    	const data = await fetch("http://localhost:3000/all-images");
	const imgs = await data.json();

    	imgs.forEach(element => {

	// Crecion del elemento img y su atributo src
	const div_img = document.createElement("div");
        const img = document.createElement("img");
        img.setAttribute("alt", element.nombre);
        img.setAttribute("src", element.url);

	// Creacion del boton para eliminar la imagen
	const btnDelete = document.createElement("button");
	btnDelete.textContent = "Eliminar";
	
	// Evento para borrar la imagen
	btnDelete.onClick = async () => {
		const confirmar = confirm(`¿Estas seguro de eliminar ${element.nombre}`);
		if(!confirmar) return;

		try {
			const response = await fetch(`/delete_img?key=${encodeURIComponent(element.nombre)}`, { 
				method: "DELETE"
			});
			const result = await response.json();

			if(!response.ok) return alert("Error: " + result.error);
			getImages();
			
		}catch(err){
			console.error("Error en la peticíon: ", err);
		}
	}	
	
	 div_img.appendChild(img);
       	 div_imgs.appendChild(div_img);
    	});
}catch (err){
	console.error("Error al cargar las imagenes: ", err);
	}
}

getImages();
