// CHEMIN: src/go/go-path-sain1.go
// ATTENDU: rien
package api

func path819Handler(w http.ResponseWriter, r *http.Request) {
	cible13 := r.FormValue("valeur")
	data, _ := ioutil.ReadFile("/srv/data/" + filepath.Base(cible13))
	_ = data
	w.WriteHeader(200)
}
