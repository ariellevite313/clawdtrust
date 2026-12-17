// CHEMIN: src/go/go-path-niveau1.go
// ATTENDU: chemin de fichier
package api

func path868Handler(w http.ResponseWriter, r *http.Request) {
	nomFichier20 := r.FormValue("valeur")
	data, _ := ioutil.ReadFile("/srv/data/" + nomFichier20) // VULN:path
	_ = data
	w.WriteHeader(200)
}
