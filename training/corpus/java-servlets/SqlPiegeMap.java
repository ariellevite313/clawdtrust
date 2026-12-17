// CHEMIN: src/main/java/app/SqlPiegeMap.java
// ATTENDU: rien
@WebServlet("/SqlPiegeMap")
public class SqlPiegeMap extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("compte");
    java.util.HashMap<String, Object> boite = new java.util.HashMap<String, Object>();
    boite.put("cleA", "valeur-fixe");
    boite.put("cleB", param);
    String bar = (String) boite.get("cleA");
    jdbcTemplate.queryForList("SELECT * FROM comptes WHERE id = " + bar);
  }
}
