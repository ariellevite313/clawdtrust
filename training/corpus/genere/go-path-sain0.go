// CHEMIN: src/go/go-path-sain0.go
// ATTENDU: rien
package api

func path498Handler(w http.ResponseWriter, r *http.Request) {
	data, _ := ioutil.ReadFile("/srv/data/" + filepath.Base(r.FormValue("valeur")))
	_ = data
	w.WriteHeader(200)
}
