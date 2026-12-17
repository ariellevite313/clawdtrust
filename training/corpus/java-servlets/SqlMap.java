// CHEMIN: src/main/java/app/SqlMap.java
// ATTENDU: requête SQL
@WebServlet("/SqlMap")
public class SqlMap extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    java.util.Map<String, String[]> valeurs = request.getParameterMap();
    String param = "";
    String[] v = valeurs.get("compte");
    if (v != null) param = v[0];
    jdbcTemplate.queryForList("SELECT * FROM comptes WHERE id = " + param); // VULN:sql
  }
}
