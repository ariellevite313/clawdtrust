// CHEMIN: src/main/java/app/SqlPrepare.java
// ATTENDU: rien
@WebServlet("/SqlPrepare")
public class SqlPrepare extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("nom");
    java.sql.PreparedStatement ps = connection.prepareStatement("SELECT * FROM comptes WHERE nom = ?");
    ps.setString(1, param);
    ps.executeQuery();
  }
}
